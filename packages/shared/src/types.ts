import { ClinicalExtraction } from "./schema";

export type Strategy = "zero_shot" | "few_shot" | "cot";

export interface RunSummary {
  id: string;
  strategy: Strategy;
  model: string;
  status: "pending" | "running" | "completed" | "failed";
  aggregateF1: number;
  hallucinationCount: number;
  schemaFailureCount: number;
  totalTokens: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
  };
  totalCostUsd: number;
  durationMs: number;
  createdAt: string;
  completedAt?: string;
}

export interface CaseResult {
  id: string;
  runId: string;
  transcriptId: string;
  prediction: ClinicalExtraction | null;
  gold: ClinicalExtraction;
  scores: FieldScores;
  hallucinations: string[];
  trace: LLMTrace;
  isSchemaValid: boolean;
  durationMs: number;
}

export interface FieldScores {
  chief_complaint: number;
  vitals: number;
  medications: SetMetric;
  diagnoses: SetMetric;
  plan: SetMetric;
  follow_up: number;
  overall: number;
}

export interface SetMetric {
  precision: number;
  recall: number;
  f1: number;
}

export interface LLMTrace {
  attempts: LLMAttempt[];
  promptHash: string;
  cacheStatus: "hit" | "miss" | "partial";
}

export interface LLMAttempt {
  request: any;
  response: any;
  error?: string;
  durationMs: number;
  tokens: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
  };
}
