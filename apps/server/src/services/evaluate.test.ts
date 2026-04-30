import { expect, test, describe } from "bun:test";
import { EvaluateService } from "./evaluate.service";

const evaluator = new EvaluateService();

describe("EvaluateService", () => {
  test("fuzzyMatch should score similarity", () => {
    expect(evaluator["fuzzyMatch"]("Hypertension", "hypertension")).toBe(1);
    expect(evaluator["fuzzyMatch"]("Tylenol 500mg", "tylenol 500 mg")).toBeGreaterThan(0.8);
  });

  test("scoreVitals should handle numeric tolerance", () => {
    const p = { bp: "120/80", hr: 72, temp_f: 98.6, spo2: 98 };
    const g = { bp: "120/80", hr: 72, temp_f: 98.7, spo2: 98 };
    expect(evaluator["scoreVitals"](p, g)).toBe(1); // 98.6 vs 98.7 is within 0.2
  });

  test("scoreSet should compute F1 correctly", () => {
    const gold = ["item1", "item2"];
    const pred = ["item1", "item3"];
    const result = evaluator["scoreSet"](pred, gold, (a, b) => a === b);
    expect(result.f1).toBe(0.5);
    expect(result.precision).toBe(0.5);
    expect(result.recall).toBe(0.5);
  });

  test("detectHallucinations should find undergrounded text", () => {
    const transcript = "Patient has a headache.";
    const prediction: any = { chief_complaint: "The patient definitely has severe pneumonia and needs immediate surgery." };
    const halls = evaluator["detectHallucinations"](transcript, prediction);
    expect(halls).toContain("root.chief_complaint");
  });
});
