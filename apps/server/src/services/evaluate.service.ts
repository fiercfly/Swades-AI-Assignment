import { ClinicalExtraction, Medication, SetMetric, FieldScores } from "@test-evals/shared";

export class EvaluateService {
  evaluate(transcript: string, prediction: ClinicalExtraction | null, gold: ClinicalExtraction): { scores: FieldScores; hallucinations: string[] } {
    if (!prediction) {
      return {
        scores: this.zeroScores(),
        hallucinations: [],
      };
    }

    const hallucinations = this.detectHallucinations(transcript, prediction);

    const scores: FieldScores = {
      chief_complaint: this.fuzzyMatch(prediction.chief_complaint, gold.chief_complaint),
      vitals: this.scoreVitals(prediction.vitals, gold.vitals),
      medications: this.scoreSet(
        prediction.medications.map(m => this.normalizeMedication(m)),
        gold.medications.map(m => this.normalizeMedication(m)),
        (p, g) => this.compareMedications(p, g)
      ),
      diagnoses: this.scoreSet(
        prediction.diagnoses.map(d => d.description.toLowerCase().trim()),
        gold.diagnoses.map(d => d.description.toLowerCase().trim()),
        (p, g) => this.fuzzyMatch(p, g) > 0.8
      ),
      plan: this.scoreSet(
        prediction.plan.map(p => p.toLowerCase().trim()),
        gold.plan.map(p => p.toLowerCase().trim()),
        (p, g) => this.fuzzyMatch(p, g) > 0.8
      ),
      follow_up: this.scoreFollowUp(prediction.follow_up, gold.follow_up),
      overall: 0,
    };

    scores.overall = (
      scores.chief_complaint +
      scores.vitals +
      scores.medications.f1 +
      scores.diagnoses.f1 +
      scores.plan.f1 +
      scores.follow_up
    ) / 6;

    return { scores, hallucinations };
  }

  private fuzzyMatch(a: string, b: string): number {
    const s1 = a.toLowerCase().trim();
    const s2 = b.toLowerCase().trim();
    if (s1 === s2) return 1;

    const len1 = s1.length;
    const len2 = s2.length;
    const matrix = Array.from({ length: len1 + 1 }, () => Array(len2 + 1).fill(0));

    for (let i = 0; i <= len1; i++) matrix[i][0] = i;
    for (let j = 0; j <= len2; j++) matrix[0][j] = j;

    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j - 1] + cost
        );
      }
    }

    return 1 - matrix[len1][len2] / Math.max(len1, len2);
  }

  private scoreVitals(p: any, g: any): number {
    let total = 0;
    let fields = ["bp", "hr", "temp_f", "spo2"];
    
    fields.forEach(f => {
      if (p[f] === g[f]) {
        total += 1;
      } else if (f === "temp_f" && typeof p[f] === "number" && typeof g[f] === "number") {
        if (Math.abs(p[f] - g[f]) <= 0.21) total += 1; // 0.2 tolerance
      }
    });

    return total / fields.length;
  }

  private scoreSet<T>(pred: T[], gold: T[], matcher: (p: T, g: T) => boolean): SetMetric {
    if (gold.length === 0) return { precision: pred.length === 0 ? 1 : 0, recall: 1, f1: pred.length === 0 ? 1 : 0 };
    if (pred.length === 0) return { precision: 1, recall: 0, f1: 0 };

    let truePositives = 0;
    const matchedGold = new Set<number>();

    pred.forEach(p => {
      for (let i = 0; i < gold.length; i++) {
        if (!matchedGold.has(i) && matcher(p, gold[i])) {
          truePositives++;
          matchedGold.add(i);
          break;
        }
      }
    });

    const precision = truePositives / pred.length;
    const recall = truePositives / gold.length;
    const f1 = (precision + recall) === 0 ? 0 : (2 * precision * recall) / (precision + recall);

    return { precision, recall, f1 };
  }

  private normalizeMedication(m: Medication): string {
    return `${m.name}|${m.dose}|${m.frequency}|${m.route}`.toLowerCase().trim();
  }

  private compareMedications(p: string, g: string): boolean {
    // Exact normalized match for simplicity, can be more advanced
    return p === g;
  }

  private scoreFollowUp(p: any, g: any): number {
    const intervalMatch = p.interval_days === g.interval_days ? 1 : 0;
    const reasonMatch = this.fuzzyMatch(p.reason || "", g.reason || "");
    return (intervalMatch + reasonMatch) / 2;
  }

  private detectHallucinations(transcript: string, prediction: ClinicalExtraction): string[] {
    const halls: string[] = [];
    const t = transcript.toLowerCase();

    // Check all string fields and arrays
    const check = (val: any, fieldPath: string) => {
      if (typeof val === "string" && val.length > 5) {
        if (!t.includes(val.toLowerCase()) && this.fuzzyMatch(val, transcript) < 0.5) {
          halls.push(fieldPath);
        }
      } else if (Array.isArray(val)) {
        val.forEach((item, i) => check(item, `${fieldPath}[${i}]`));
      } else if (typeof val === "object" && val !== null) {
        Object.entries(val).forEach(([k, v]) => check(v, `${fieldPath}.${k}`));
      }
    };

    check(prediction, "root");
    return halls;
  }

  private zeroScores(): FieldScores {
    return {
      chief_complaint: 0,
      vitals: 0,
      medications: { precision: 0, recall: 0, f1: 0 },
      diagnoses: { precision: 0, recall: 0, f1: 0 },
      plan: { precision: 0, recall: 0, f1: 0 },
      follow_up: 0,
      overall: 0,
    };
  }
}
