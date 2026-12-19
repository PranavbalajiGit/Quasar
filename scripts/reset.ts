import { loadEnvConfig } from "@next/env";
import fs from "node:fs";
import path from "node:path";
import { databasePath, getDb } from "../src/lib/db";
import { seedDatabase } from "../src/lib/seed";

loadEnvConfig(process.cwd());

const target = databasePath();
if (target !== ":memory:") {
  for (const suffix of ["", "-wal", "-shm"]) {
    const file = `${path.resolve(target)}${suffix}`;
    if (fs.existsSync(file)) fs.rmSync(file);
  }
  console.log(`Removed ${target}`);
}

const summary = seedDatabase(getDb());
console.log(`Recreated database with ${summary.itemsCreated} sample items and ${summary.sources} sources.`);
