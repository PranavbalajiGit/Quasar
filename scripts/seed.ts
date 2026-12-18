import { loadEnvConfig } from "@next/env";
import { databasePath, getDb } from "../src/lib/db";
import { seedDatabase } from "../src/lib/seed";

loadEnvConfig(process.cwd());

const db = getDb();
const summary = seedDatabase(db);
console.log(`Seeded ${databasePath()}`);
console.log(
  [
    `${summary.sources} sources`,
    `${summary.topics} topics`,
    `${summary.itemsCreated} new sample items`,
    `${summary.skipped} items already present`,
    summary.usersCreated.length ? `new users: ${summary.usersCreated.join(", ")}` : "users already existed",
  ].join(" · "),
);

if (process.env.APP_ENV !== "production") {
  console.log("\nLocal demo credentials");
  console.log(`  admin  ${process.env.INITIAL_ADMIN_EMAIL || "admin@quasar.local"} / ${process.env.INITIAL_ADMIN_PASSWORD || "quasar-admin"}`);
  console.log("  reader reader@quasar.local / quasar-reader");
  console.log("\nSample items are marked with metadata.seed = true and flagged in the UI.");
}
