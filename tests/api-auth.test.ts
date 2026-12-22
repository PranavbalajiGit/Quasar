import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/types";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  runIngestion: vi.fn(),
  setItemState: vi.fn(),
  savePreferences: vi.fn(),
  updateDisplayName: vi.fn(),
  setUserActive: vi.fn(),
  rateLimit: vi.fn(),
  db: { name: "test-db" },
}));

vi.mock("@/lib/auth/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/ingestion/run", () => ({ runIngestion: mocks.runIngestion }));
vi.mock("@/lib/feed", () => ({ setItemState: mocks.setItemState }));
vi.mock("@/lib/user-data", () => ({
  savePreferences: mocks.savePreferences,
  updateDisplayName: mocks.updateDisplayName,
  setUserActive: mocks.setUserActive,
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/db", () => ({ getDb: () => mocks.db }));

import { POST as adminIngest } from "@/app/api/admin/ingest/route";
import { POST as userActive } from "@/app/api/admin/users/[id]/active/route";
import { POST as cronIngest } from "@/app/api/cron/ingest/route";
import { POST as itemState } from "@/app/api/items/[id]/state/route";
import { POST as preferences } from "@/app/api/preferences/route";

const appUrl = "http://localhost:3000";

function session(role: "admin" | "user" = "user", id = "user-1"): SessionUser {
  return {
    id,
    email: `${role}@example.com`,
    displayName: role === "admin" ? "Admin" : "Reader",
    role,
  };
}

function post(
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(`${appUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function parameters(id: string) {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rateLimit.mockReturnValue(true);
  mocks.getSessionUser.mockResolvedValue(null);
  mocks.runIngestion.mockResolvedValue({
    runId: "run-1",
    locked: false,
    status: "success",
    created: 3,
    updated: 1,
    skipped: 0,
    errors: 0,
    sources: [
      {
        source_key: "rss",
        status: "success",
        items_fetched: 4,
        items_created: 3,
        items_updated: 1,
        error_message: null,
      },
    ],
  });
});

afterEach(() => {
  delete process.env.CRON_SECRET;
});

describe("admin ingestion route", () => {
  it("requires a session", async () => {
    const response = await adminIngest(post("/api/admin/ingest"));
    expect(response.status).toBe(401);
    expect(mocks.runIngestion).not.toHaveBeenCalled();
  });

  it("forbids non-admins on the server", async () => {
    mocks.getSessionUser.mockResolvedValue(session("user"));
    const response = await adminIngest(post("/api/admin/ingest"));
    expect(response.status).toBe(403);
    expect(mocks.runIngestion).not.toHaveBeenCalled();
  });

  it("rejects a cross-origin request before doing work", async () => {
    mocks.getSessionUser.mockResolvedValue(session("admin"));
    const response = await adminIngest(
      post("/api/admin/ingest", undefined, { origin: "https://evil.example" }),
    );
    expect(response.status).toBe(403);
    expect(mocks.runIngestion).not.toHaveBeenCalled();
  });

  it("runs ingestion for an admin and reports per-source results", async () => {
    mocks.getSessionUser.mockResolvedValue(session("admin", "admin-1"));
    const response = await adminIngest(post("/api/admin/ingest"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ ok: true, status: "success", created: 3 });
    expect(body.sources).toEqual([
      { source: "rss", status: "success", fetched: 4, created: 3, updated: 1, error: null },
    ]);
    expect(mocks.runIngestion).toHaveBeenCalledWith(
      mocks.db,
      expect.objectContaining({ triggeredBy: "admin:admin-1", force: true }),
    );
  });

  it("returns 409 when another run holds the lock", async () => {
    mocks.getSessionUser.mockResolvedValue(session("admin"));
    mocks.runIngestion.mockResolvedValue({
      runId: null,
      locked: true,
      status: "locked",
      created: 0,
      updated: 0,
      skipped: 0,
      errors: 0,
      sources: [],
      message: "Another ingestion run is already in progress.",
    });
    const response = await adminIngest(post("/api/admin/ingest"));
    expect(response.status).toBe(409);
  });
});

describe("item state route", () => {
  it("requires a session", async () => {
    const response = await itemState(post("/api/items/item-1/state", { isRead: true }), parameters("item-1"));
    expect(response.status).toBe(401);
    expect(mocks.setItemState).not.toHaveBeenCalled();
  });

  it("uses the session user id and ignores a body-supplied user id", async () => {
    mocks.getSessionUser.mockResolvedValue(session("user", "reader-1"));
    mocks.setItemState.mockReturnValue({ is_read: 1, is_bookmarked: 0 });
    const response = await itemState(
      post("/api/items/item-1/state", { isRead: true, userId: "attacker" }),
      parameters("item-1"),
    );
    expect(response.status).toBe(200);
    expect(mocks.setItemState).toHaveBeenCalledWith(mocks.db, "reader-1", "item-1", { isRead: true });
  });

  it("validates the update body", async () => {
    mocks.getSessionUser.mockResolvedValue(session());
    const response = await itemState(post("/api/items/item-1/state", {}), parameters("item-1"));
    expect(response.status).toBe(400);
    expect(mocks.setItemState).not.toHaveBeenCalled();
  });
});

describe("preferences route", () => {
  it("requires a session", async () => {
    const response = await preferences(post("/api/preferences", { default_sort: "top" }));
    expect(response.status).toBe(401);
  });

  it("saves preferences for the session user only", async () => {
    mocks.getSessionUser.mockResolvedValue(session("user", "reader-1"));
    mocks.savePreferences.mockReturnValue({ default_sort: "top" });
    const response = await preferences(
      post("/api/preferences", { default_sort: "top", user_id: "attacker" }),
    );
    expect(response.status).toBe(200);
    expect(mocks.savePreferences).toHaveBeenCalledWith(mocks.db, "reader-1", { default_sort: "top" });
  });

  it("rejects unknown preference values", async () => {
    mocks.getSessionUser.mockResolvedValue(session());
    const response = await preferences(post("/api/preferences", { default_sort: "random" }));
    expect(response.status).toBe(400);
  });
});

describe("user administration route", () => {
  it("requires an admin", async () => {
    mocks.getSessionUser.mockResolvedValue(session("user"));
    const response = await userActive(
      post("/api/admin/users/user-2/active", { active: false }),
      parameters("user-2"),
    );
    expect(response.status).toBe(403);
    expect(mocks.setUserActive).not.toHaveBeenCalled();
  });

  it("lets an admin disable a user", async () => {
    mocks.getSessionUser.mockResolvedValue(session("admin", "admin-1"));
    const response = await userActive(
      post("/api/admin/users/user-2/active", { active: false }),
      parameters("user-2"),
    );
    expect(response.status).toBe(200);
    expect(mocks.setUserActive).toHaveBeenCalledWith(mocks.db, "admin-1", "user-2", false);
  });
});

describe("cron ingestion route", () => {
  it("reports 503 when no secret is configured", async () => {
    const response = await cronIngest(post("/api/cron/ingest"));
    expect(response.status).toBe(503);
    expect(mocks.runIngestion).not.toHaveBeenCalled();
  });

  it("rejects a missing or incorrect bearer token", async () => {
    process.env.CRON_SECRET = "top-secret";
    expect((await cronIngest(post("/api/cron/ingest"))).status).toBe(401);
    expect(
      (await cronIngest(post("/api/cron/ingest", undefined, { authorization: "Bearer wrong" })))
        .status,
    ).toBe(401);
    expect(mocks.runIngestion).not.toHaveBeenCalled();
  });

  it("runs ingestion with a valid bearer token", async () => {
    process.env.CRON_SECRET = "top-secret";
    const response = await cronIngest(
      post("/api/cron/ingest", undefined, { authorization: "Bearer top-secret" }),
    );
    expect(response.status).toBe(200);
    expect(mocks.runIngestion).toHaveBeenCalledWith(
      mocks.db,
      expect.objectContaining({ triggeredBy: "schedule", force: true }),
    );
  });

  it("returns 409 while another run holds the lock", async () => {
    process.env.CRON_SECRET = "top-secret";
    mocks.runIngestion.mockResolvedValue({
      runId: null,
      locked: true,
      status: "locked",
      created: 0,
      updated: 0,
      skipped: 0,
      errors: 0,
      sources: [],
    });
    const response = await cronIngest(
      post("/api/cron/ingest", undefined, { authorization: "Bearer top-secret" }),
    );
    expect(response.status).toBe(409);
  });
});
