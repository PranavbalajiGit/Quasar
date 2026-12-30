import type { DB } from "@/lib/db";
import type { Developer } from "@/types";
import { nowIso } from "@/lib/utils";

export const MAX_DEVELOPER_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_PHOTO_MIMES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type AllowedPhotoMime = (typeof ALLOWED_PHOTO_MIMES)[number];

export interface DeveloperDetailsInput {
  name: string;
  roleTitle?: string;
  bio?: string;
  linkedinUrl: string;
}

interface DeveloperRow {
  id: string;
  name: string;
  role_title: string;
  bio: string;
  linkedin_url: string;
  sort_order: number;
  has_photo: number;
  created_at: string;
  updated_at: string;
}

function photoUrlFor(id: string, hasPhoto: boolean, updatedAt: string): string | null {
  if (!hasPhoto) return null;
  return `/api/developers/${encodeURIComponent(id)}/photo?v=${encodeURIComponent(updatedAt)}`;
}

function toDeveloper(row: DeveloperRow): Developer {
  const hasPhoto = row.has_photo === 1;
  return {
    id: row.id,
    name: row.name,
    role_title: row.role_title,
    bio: row.bio,
    linkedin_url: row.linkedin_url,
    sort_order: row.sort_order,
    has_photo: hasPhoto,
    photo_url: photoUrlFor(row.id, hasPhoto, row.updated_at),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const DEVELOPER_SELECT = `
  SELECT id, name, role_title, bio, linkedin_url, sort_order,
         (photo_data IS NOT NULL) AS has_photo, created_at, updated_at
  FROM developers
`;

export function listDevelopers(db: DB): Developer[] {
  return db
    .prepare(`${DEVELOPER_SELECT} ORDER BY sort_order ASC, created_at ASC, id ASC`)
    .all<DeveloperRow>()
    .map(toDeveloper);
}

export function getDeveloper(db: DB, id: string): Developer | null {
  const row = db.prepare(`${DEVELOPER_SELECT} WHERE id = ?`).get<DeveloperRow>(id);
  return row ? toDeveloper(row) : null;
}

export function validateLinkedInUrl(raw: string): string {
  const value = raw.trim();
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a valid LinkedIn URL.");
  }
  if (url.protocol !== "https:") throw new Error("LinkedIn URL must use https://.");
  const host = url.hostname.toLowerCase();
  if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) {
    throw new Error("LinkedIn URL must be on linkedin.com.");
  }
  return url.toString();
}

export function updateDeveloperDetails(db: DB, id: string, input: DeveloperDetailsInput): Developer {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 120) {
    throw new Error("Name must be between 2 and 120 characters.");
  }
  const roleTitle = (input.roleTitle ?? "Developer").trim().slice(0, 80);
  const bio = (input.bio ?? "").trim();
  if (bio.length > 500) throw new Error("Bio must be 500 characters or fewer.");
  const linkedinUrl = validateLinkedInUrl(input.linkedinUrl);

  const result = db
    .prepare(
      `UPDATE developers
       SET name = ?, role_title = ?, bio = ?, linkedin_url = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(name, roleTitle, bio, linkedinUrl, nowIso(), id);
  if (result.changes === 0) throw new Error("Developer not found.");

  const updated = getDeveloper(db, id);
  if (!updated) throw new Error("Developer not found.");
  return updated;
}

/** Identify real image bytes rather than trusting a client-supplied Content-Type. */
export function sniffImageMime(bytes: Uint8Array): AllowedPhotoMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export function setDeveloperPhoto(db: DB, id: string, bytes: Uint8Array): Developer {
  if (bytes.byteLength === 0) throw new Error("Choose an image to upload.");
  if (bytes.byteLength > MAX_DEVELOPER_PHOTO_BYTES) {
    throw new Error("Photo must be 5 MB or smaller.");
  }
  const mime = sniffImageMime(bytes);
  if (!mime) throw new Error("Upload a JPEG, PNG, WebP, or GIF image.");

  const existing = getDeveloper(db, id);
  if (!existing) throw new Error("Developer not found.");

  const updatedAt = nowIso();
  db.prepare(
    `UPDATE developers
     SET photo_mime = ?, photo_data = ?, updated_at = ?
     WHERE id = ?`,
  ).run(mime, bytes, updatedAt, id);

  const updated = getDeveloper(db, id);
  if (!updated) throw new Error("Developer not found.");
  return updated;
}

export function clearDeveloperPhoto(db: DB, id: string): Developer {
  const result = db
    .prepare(`UPDATE developers SET photo_mime = NULL, photo_data = NULL, updated_at = ? WHERE id = ?`)
    .run(nowIso(), id);
  if (result.changes === 0) throw new Error("Developer not found.");
  const updated = getDeveloper(db, id);
  if (!updated) throw new Error("Developer not found.");
  return updated;
}

export function getDeveloperPhoto(db: DB, id: string): { mime: string; data: Buffer } | null {
  const row = db
    .prepare("SELECT photo_mime, photo_data FROM developers WHERE id = ?")
    .get(id) as { photo_mime: string | null; photo_data: Uint8Array | null } | undefined;
  if (!row || !row.photo_data || !row.photo_mime) return null;
  return { mime: row.photo_mime, data: Buffer.from(row.photo_data) };
}
