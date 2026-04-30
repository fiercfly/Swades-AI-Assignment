import { pgTable, text, timestamp, jsonb, integer, real, uuid } from "drizzle-orm/pg-core";

type Strategy = "zero_shot" | "few_shot" | "cot";

export const runs = pgTable("runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  strategy: text("strategy").$type<Strategy>().notNull(),
  model: text("model").notNull(),
  status: text("status").$type<"pending" | "running" | "completed" | "failed">().notNull().default("pending"),
  aggregateF1: real("aggregate_f1").notNull().default(0),
  fieldScores: jsonb("field_scores").$type<Record<string, number>>().notNull().default({}),
  hallucinationCount: integer("hallucination_count").notNull().default(0),
  schemaFailureCount: integer("schema_failure_count").notNull().default(0),
  totalTokens: jsonb("total_tokens").$type<{
    input: number;
    output: number;
  }>().notNull().default({ input: 0, output: 0 }),
  totalCostUsd: real("total_cost_usd").notNull().default(0),
  durationMs: integer("duration_ms").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
});

export const caseResults = pgTable("case_results", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id").references(() => runs.id).notNull(),
  transcriptId: text("transcript_id").notNull(),
  prediction: jsonb("prediction"),
  gold: jsonb("gold").notNull(),
  scores: jsonb("scores").notNull(),
  hallucinations: jsonb("hallucinations").$type<string[]>().notNull().default([]),
  trace: jsonb("trace").notNull(),
  isSchemaValid: integer("is_schema_valid").notNull().default(1), // 1 for true, 0 for false
  durationMs: integer("duration_ms").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
