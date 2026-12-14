import { loadEnvConfig } from "@next/env";
import fs from "node:fs";
import path from "node:path";
import { closeDb, databasePath, getDb } from "../src/lib/db";

loadEnvConfig(process.cwd());

const source = databasePath();
if (source === ":memory:") {
  console.error("Cannot back up an in-memory database.");
  process.exit(1);
}

const directory = path.resolve(process.env.BACKUP_DIR || path.join(process.cwd(), "backups"));
fs.mkdirSync(directory, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const destination = path.join(directory, `quasar-${stamp}.db`);

const db = getDb();
try {
  // VACUUM INTO creates a consistent, compacted snapshot without stopping the
  // app. WAL contents are included, so do not copy the -wal file separately.
  db.prepare("VACUUM INTO ?").run(destination);
  console.log(`Backup written to ${destination}`);
  console.log(`Size: ${(fs.statSync(destination).size / 1024).toFixed(1)} KiB`);
} finally {
  closeDb();
}
