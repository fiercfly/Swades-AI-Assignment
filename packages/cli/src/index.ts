import { RunnerService } from "../../../apps/server/src/services/runner.service";
import { db } from "../../db";
import { runs } from "../../db/schema";
import { eq } from "drizzle-orm";
import { parseArgs } from "util";

async function main() {
  const { values } = parseArgs({
    args: Bun.argv,
    options: {
      strategy: { type: "string" },
      model: { type: "string", default: "claude-haiku-4-5-20251001" },
    },
    strict: false,
    allowPositionals: true,
  });

  const strategy = values.strategy as any;
  if (!strategy) {
    console.error("Please provide a strategy: --strategy=zero_shot|few_shot|cot");
    process.exit(1);
  }

  console.log(`Starting eval with strategy: ${strategy}, model: ${values.model}...`);
  const runner = new RunnerService();
  const runId = await runner.startRun(strategy, values.model!);

  console.log(`Run ID: ${runId}. Waiting for completion...`);

  // Simple poll for CLI
  while (true) {
    const [run] = await db.select().from(runs).where(eq(runs.id, runId)).limit(1);
    if (run.status === "completed") {
      console.log("\nEval completed!");
      console.table({
        "Strategy": run.strategy,
        "Aggregate F1": run.aggregateF1.toFixed(4),
        "Hallucinations": run.hallucinationCount,
        "Schema Failures": run.schemaFailureCount,
        "Cost (USD)": `$${run.totalCostUsd.toFixed(4)}`,
      });
      process.exit(0);
    } else if (run.status === "failed") {
      console.error("Run failed.");
      process.exit(1);
    }
    
    const progress = runner.getProgress(runId);
    if (progress) {
      process.stdout.write(`\rProgress: ${progress.progress}/${progress.total} cases...`);
    }
    await new Promise(r => setTimeout(r, 2000));
  }
}

main().catch(console.error);
