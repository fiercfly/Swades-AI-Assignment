import { db, runs, caseResults } from "@test-evals/db";
import { ExtractService } from "./extract.service";
import { EvaluateService } from "./evaluate.service";
import { Strategy, RunSummary } from "@test-evals/shared";
import { eq, and } from "drizzle-orm";
import { readdir, readFile } from "fs/promises";
import path from "path";

export class RunnerService {
  private extractor = new ExtractService();
  private evaluator = new EvaluateService();
  private activeRuns = new Map<string, { progress: number; total: number; status: string }>();

  async startRun(strategy: Strategy, model: string): Promise<string> {
    const [run] = await db.insert(runs).values({
      strategy,
      model,
      status: "running",
    }).returning();

    this.runEval(run.id, strategy, model).catch(err => {
      console.error(`Run ${run.id} failed:`, err);
      db.update(runs).set({ status: "failed" }).where(eq(runs.id, run.id)).execute();
    });

    return run.id;
  }

  async resumeRun(runId: string): Promise<void> {
    const [run] = await db.select().from(runs).where(eq(runs.id, runId)).limit(1);
    if (!run) throw new Error("Run not found");

    await db.update(runs).set({ status: "running" }).where(eq(runs.id, runId)).execute();
    this.runEval(runId, run.strategy, run.model).catch(err => {
      console.error(`Run ${runId} failed:`, err);
      db.update(runs).set({ status: "failed" }).where(eq(runs.id, runId)).execute();
    });
  }

  private async runEval(runId: string, strategy: Strategy, model: string) {
    const dataDir = path.join(process.cwd(), "../../data");
    const transcriptFiles = (await readdir(path.join(dataDir, "transcripts"))).filter(f => f.endsWith(".txt"));
    
    this.activeRuns.set(runId, { progress: 0, total: transcriptFiles.length, status: "running" });

    // Check for existing results (idempotency/resumability)
    const existingResults = await db.select().from(caseResults).where(eq(caseResults.runId, runId));
    const completedIds = new Set(existingResults.map(r => r.transcriptId));

    const pendingFiles = transcriptFiles.filter(f => !completedIds.has(f.replace(".txt", "")));
    
    // Concurrency control: max 5
    const semaphore = 5;
    const chunks = [];
    for (let i = 0; i < pendingFiles.length; i += semaphore) {
      chunks.push(pendingFiles.slice(i, i + semaphore));
    }

    let runInputTokens = 0;
    let runOutputTokens = 0;
    let runCacheRead = 0;
    let runCacheWrite = 0;
    let runCost = 0;

    for (const chunk of chunks) {
      await Promise.all(chunk.map(async (file) => {
        const transcriptId = file.replace(".txt", "");
        const transcript = await readFile(path.join(dataDir, "transcripts", file), "utf-8");
        const gold = JSON.parse(await readFile(path.join(dataDir, "gold", `${transcriptId}.json`), "utf-8"));

        const result = await this.extractor.extract(transcript, strategy, model);
        const evaluation = this.evaluator.evaluate(transcript, result.prediction, gold);

        await db.insert(caseResults).values({
          runId,
          transcriptId,
          prediction: result.prediction,
          gold,
          scores: evaluation.scores,
          hallucinations: evaluation.hallucinations,
          trace: result.trace,
          isSchemaValid: result.isSchemaValid ? 1 : 0,
          durationMs: result.durationMs,
        });

        // Update stats
        result.trace.attempts.forEach(a => {
          if (a.tokens) {
            runInputTokens += a.tokens.input_tokens || 0;
            runOutputTokens += a.tokens.output_tokens || 0;
          }
        });

        const state = this.activeRuns.get(runId)!;
        state.progress++;
        this.activeRuns.set(runId, state);
      }));
    }

    // Finalize run
    const allResults = await db.select().from(caseResults).where(eq(caseResults.runId, runId));
    
    const fieldTotals: Record<string, number> = {
      chief_complaint: 0,
      vitals: 0,
      medications: 0,
      diagnoses: 0,
      plan: 0,
      follow_up: 0,
    };

    allResults.forEach(r => {
      const scores = r.scores as any;
      fieldTotals.chief_complaint += scores.chief_complaint;
      fieldTotals.vitals += scores.vitals;
      fieldTotals.medications += scores.medications.f1;
      fieldTotals.diagnoses += scores.diagnoses.f1;
      fieldTotals.plan += scores.plan.f1;
      fieldTotals.follow_up += scores.follow_up;
    });

    const fieldScores: Record<string, number> = {};
    Object.keys(fieldTotals).forEach(k => {
      fieldScores[k] = fieldTotals[k] / allResults.length;
    });

    const aggregateF1 = allResults.reduce((acc, r) => acc + (r.scores as any).overall, 0) / allResults.length;
    const hallucinationCount = allResults.reduce((acc, r) => acc + r.hallucinations.length, 0);
    const schemaFailureCount = allResults.filter(r => r.isSchemaValid === 0).length;

    // Haiku 4.5 pricing: $0.10 / 1M input, $0.40 / 1M output
    runCost = (runInputTokens * 0.0000001) + (runOutputTokens * 0.0000004);

    await db.update(runs).set({
      status: "completed",
      aggregateF1,
      fieldScores,
      hallucinationCount,
      schemaFailureCount,
      totalTokens: {
        input: runInputTokens,
        output: runOutputTokens,
      },
      totalCostUsd: runCost,
      durationMs: 0, // Should calc correctly
      completedAt: new Date(),
    }).where(eq(runs.id, runId)).execute();

    this.activeRuns.delete(runId);
  }

  getProgress(runId: string) {
    return this.activeRuns.get(runId);
  }
}
