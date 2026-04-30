import { expect, test, describe } from "bun:test";
import { EvaluateService } from "./evaluate.service";

const evaluator = new EvaluateService();

describe("EvaluateService Additional", () => {
  test("scoreFollowUp should compare interval and reason", () => {
    const p = { interval_days: 7, reason: "Checkup" };
    const g = { interval_days: 7, reason: "Routine checkup" };
    expect(evaluator["scoreFollowUp"](p, g)).toBeGreaterThan(0.7);
  });

  test("scoreSet with empty gold should handle correctly", () => {
    const result = evaluator["scoreSet"](["item1"], [], (a, b) => a === b);
    expect(result.recall).toBe(1);
    expect(result.precision).toBe(0);
  });

  test("zeroScores should return default values", () => {
    const scores = evaluator["zeroScores"]();
    expect(scores.overall).toBe(0);
    expect(scores.medications.f1).toBe(0);
  });

  test("evaluate with null prediction should return zero scores", () => {
    const gold: any = { chief_complaint: "Cold" };
    const { scores } = evaluator.evaluate("transcript", null, gold);
    expect(scores.overall).toBe(0);
  });
});
