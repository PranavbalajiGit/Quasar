import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DB } from "@/lib/db";
import { migrateDb } from "@/lib/db";
import type { SessionUser } from "@/types";
import {
  clearDeveloperPhoto,
  getDeveloperPhoto,
  listDevelopers,
  setDeveloperPhoto,
  sniffImageMime,
  updateDeveloperDetails,
} from "@/lib/developers";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  db: null as unknown as DB,
}));

vi.mock("@/lib/auth/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db")>();
  return { ...actual, getDb: () => mocks.db };
});

import { POST as updateDetails } from "@/app/api/admin/developers/[id]/route";
import { POST as updatePhoto } from "@/app/api/admin/developers/[id]/photo/route";
import { GET as viewPhoto } from "@/app/api/developers/[id]/photo/route";

const appUrl = "http://localhost:3000";
const PRANAV_ID = "dev-pranav-balaji-p-ma";
const KRISHNA_ID = "dev-krishnaprasath-sk";
const PNG_BYTES = new Uint8Array(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  ),
);

function session(role: "admin" | "user"): SessionUser {
  return { id: `${role}-1`, email: `${role}@example.com`, displayName: role, role };
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

function jsonPost(path: string, body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(`${appUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: appUrl, ...headers },
    body: JSON.stringify(body),
  });
}

function photoPost(id: string, form: FormData, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(`${appUrl}/api/admin/developers/${id}/photo`, {
    method: "POST",
    headers: { origin: appUrl, ...headers },
    body: form,
  });
}

beforeEach(async () => {
  const { createTestDb } = await vi.importActual<typeof import("@/lib/db")>("@/lib/db");
  mocks.db = createTestDb();
  mocks.getSessionUser.mockResolvedValue(null);
});

afterEach(() => {
  mocks.db?.close();
});

describe("developer schema and defaults", () => {
  it("seeds both developers with portraits left as placeholders", () => {
    const developers = listDevelopers(mocks.db);
    expect(developers.map((entry) => entry.name)).toEqual([
      "PRANAV BALAJI P MA",
      "KRISHNAPRASATH SK",
    ]);
    expect(developers.map((entry) => entry.linkedin_url)).toEqual([
      "https://www.linkedin.com/in/pranavbalajitechie/",
      "https://www.linkedin.com/in/krishnaprasath-s-k-7800a8273",
    ]);
    expect(developers.every((entry) => !entry.has_photo && entry.photo_url === null)).toBe(true);
  });

  it("does not duplicate developer rows when migrations run again", () => {
    migrateDb(mocks.db);
    expect(listDevelopers(mocks.db)).toHaveLength(2);
  });
});

describe("developer details and photo storage", () => {
  it("updates details and validates LinkedIn URLs", () => {
    const updated = updateDeveloperDetails(mocks.db, PRANAV_ID, {
      name: "Pranav Balaji P MA",
      roleTitle: "Founder & Lead Developer",
      bio: "Built Quasar.",
      linkedinUrl: "https://www.linkedin.com/in/pranavbalajitechie/",
    });
    expect(updated.name).toBe("Pranav Balaji P MA");
    expect(updated.role_title).toBe("Founder & Lead Developer");
    expect(updated.bio).toBe("Built Quasar.");

    expect(() =>
      updateDeveloperDetails(mocks.db, PRANAV_ID, {
        name: "Pranav",
        linkedinUrl: "http://linkedin.com/in/x",
      }),
    ).toThrow(/https/i);
    expect(() =>
      updateDeveloperDetails(mocks.db, PRANAV_ID, {
        name: "Pranav",
        linkedinUrl: "https://linkedin.com.evil.example/in/x",
      }),
    ).toThrow(/linkedin\.com/i);
    expect(() =>
      updateDeveloperDetails(mocks.db, "missing", {
        name: "Pranav",
        linkedinUrl: "https://www.linkedin.com/in/x",
      }),
    ).toThrow("Developer not found.");
  });

  it("stores, serves, and clears photo bytes", () => {
    const updated = setDeveloperPhoto(mocks.db, KRISHNA_ID, PNG_BYTES);
    expect(updated.has_photo).toBe(true);
    expect(updated.photo_url).toContain(`/api/developers/${KRISHNA_ID}/photo`);

    const stored = getDeveloperPhoto(mocks.db, KRISHNA_ID);
    expect(stored?.mime).toBe("image/png");
    expect(new Uint8Array(stored!.data)).toEqual(PNG_BYTES);

    const cleared = clearDeveloperPhoto(mocks.db, KRISHNA_ID);
    expect(cleared.has_photo).toBe(false);
    expect(cleared.photo_url).toBeNull();
    expect(getDeveloperPhoto(mocks.db, KRISHNA_ID)).toBeNull();
  });

  it("sniffs real image signatures and rejects non-images", () => {
    expect(sniffImageMime(PNG_BYTES)).toBe("image/png");
    expect(sniffImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe("image/jpeg");
    expect(sniffImageMime(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBe("image/gif");
    expect(sniffImageMime(new TextEncoder().encode("<html>not an image</html>"))).toBeNull();
    expect(() =>
      setDeveloperPhoto(mocks.db, PRANAV_ID, new TextEncoder().encode("<script>alert(1)</script>")),
    ).toThrow(/JPEG, PNG/);
  });
});

describe("developer admin APIs enforce authorization", () => {
  const detailsUrl = `/api/admin/developers/${PRANAV_ID}`;
  const validBody = {
    name: "Updated Name",
    roleTitle: "Developer",
    bio: "Updated bio",
    linkedinUrl: "https://www.linkedin.com/in/pranavbalajitechie/",
  };

  it("rejects unauthenticated and non-admin detail updates", async () => {
    expect((await updateDetails(jsonPost(detailsUrl, validBody), params(PRANAV_ID))).status).toBe(401);

    mocks.getSessionUser.mockResolvedValue(session("user"));
    expect((await updateDetails(jsonPost(detailsUrl, validBody), params(PRANAV_ID))).status).toBe(403);
    expect(listDevelopers(mocks.db)[0].name).toBe("PRANAV BALAJI P MA");
  });

  it("rejects cross-origin detail updates", async () => {
    mocks.getSessionUser.mockResolvedValue(session("admin"));
    const res = await updateDetails(
      jsonPost(detailsUrl, validBody, { origin: "https://evil.example" }),
      params(PRANAV_ID),
    );
    expect(res.status).toBe(403);
  });

  it("lets admins update details and reports missing rows and bad payloads", async () => {
    mocks.getSessionUser.mockResolvedValue(session("admin"));
    const res = await updateDetails(jsonPost(detailsUrl, validBody), params(PRANAV_ID));
    expect(res.status).toBe(200);
    expect((await res.json()).developer.name).toBe("Updated Name");

    const missing = await updateDetails(
      jsonPost("/api/admin/developers/missing", validBody),
      params("missing"),
    );
    expect(missing.status).toBe(404);

    const invalid = await updateDetails(jsonPost(detailsUrl, { name: "x" }), params(PRANAV_ID));
    expect(invalid.status).toBe(400);
  });

  it("only lets admins upload or remove photos", async () => {
    const form = new FormData();
    form.set("photo", new File([PNG_BYTES], "portrait.png", { type: "image/png" }));

    expect((await updatePhoto(photoPost(PRANAV_ID, form), params(PRANAV_ID))).status).toBe(401);

    mocks.getSessionUser.mockResolvedValue(session("user"));
    expect((await updatePhoto(photoPost(PRANAV_ID, form), params(PRANAV_ID))).status).toBe(403);
    expect(getDeveloperPhoto(mocks.db, PRANAV_ID)).toBeNull();

    mocks.getSessionUser.mockResolvedValue(session("admin"));
    const badForm = new FormData();
    badForm.set("photo", new File(["<script>bad()</script>"], "evil.png", { type: "image/png" }));
    expect((await updatePhoto(photoPost(PRANAV_ID, badForm), params(PRANAV_ID))).status).toBe(400);

    const ok = await updatePhoto(photoPost(PRANAV_ID, form), params(PRANAV_ID));
    expect(ok.status).toBe(200);
    expect((await ok.json()).developer.has_photo).toBe(true);
    expect(getDeveloperPhoto(mocks.db, PRANAV_ID)).not.toBeNull();

    const removeForm = new FormData();
    removeForm.set("action", "remove");
    const removed = await updatePhoto(photoPost(PRANAV_ID, removeForm), params(PRANAV_ID));
    expect(removed.status).toBe(200);
    expect(getDeveloperPhoto(mocks.db, PRANAV_ID)).toBeNull();
  });
});

describe("developer photo viewing API", () => {
  it("requires sign-in and lets regular users view uploaded portraits", async () => {
    setDeveloperPhoto(mocks.db, PRANAV_ID, PNG_BYTES);
    const url = `${appUrl}/api/developers/${PRANAV_ID}/photo`;

    expect((await viewPhoto(new NextRequest(url), params(PRANAV_ID))).status).toBe(401);

    mocks.getSessionUser.mockResolvedValue(session("user"));
    const res = await viewPhoto(new NextRequest(url), params(PRANAV_ID));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it("returns 404 for developers without a photo", async () => {
    mocks.getSessionUser.mockResolvedValue(session("user"));
    const res = await viewPhoto(
      new NextRequest(`${appUrl}/api/developers/${KRISHNA_ID}/photo`),
      params(KRISHNA_ID),
    );
    expect(res.status).toBe(404);
  });
});
