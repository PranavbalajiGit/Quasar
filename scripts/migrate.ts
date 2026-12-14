import { loadEnvConfig } from "@next/env";
import { databasePath, getDb } from "../src/lib/db";

loadEnvConfig(process.cwd());

const db = getDb();
const versions = db.prepare("SELECT version, applied_at FROM schema_migrations ORDER BY version").all();
console.log(`Database ready at ${databasePath()}`);
console.table(versions);
console.log("Migrations are tracked in src/lib/db/schema.ts and recorded in schema_migrations.");
