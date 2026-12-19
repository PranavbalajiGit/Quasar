import { loadEnvConfig } from "@next/env";
import { closeDb, getDb, databasePath } from "../src/lib/db";
import { runIngestion } from "../src/lib/ingestion/run";

loadEnvConfig(process.cwd());

const db = getDb();
console.log(`Ingesting into ${databasePath()} …`);

try {
  const result = await runIngestion(db, {
    triggeredBy: "cli",
    force: true,
    limitPerSource: Number(process.env.INGESTION_BATCH_SIZE || 40),
  });
  console.log(
    JSON.stringify(
      {
        status: result.status,
        created: result.created,
        updated: result.updated,
        skipped: result.skipped,
        errors: result.errors,
        sources: result.sources.map((log) => ({
          source: log.source_key,
          status: log.status,
          fetched: log.items_fetched,
          created: log.items_created,
          error: log.error_message,
        })),
      },
      null,
      2,
    ),
  );
  if (result.status === "failed") process.exitCode = 1;
} finally {
  closeDb();
}
