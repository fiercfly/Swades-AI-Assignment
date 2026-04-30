import Anthropic from "@anthropic-ai/sdk";
import { ClinicalExtraction, ClinicalExtractionSchema, Strategy } from "@test-evals/shared";

export interface ExtractionResult {
  prediction: ClinicalExtraction | null;
  isSchemaValid: boolean;
  trace: {
    attempts: any[];
    strategy: string;
  };
  durationMs: number;
}

export class LLMService {
  private client: Anthropic | null = null;

  constructor(apiKey?: string) {
    const key = apiKey || process.env.ANTHROPIC_API_KEY;
    // Standard check: only initialize if a valid key is provided
    if (key && key.startsWith("sk-")) {
      this.client = new Anthropic({ apiKey: key });
    }
  }

  async extract(
    transcript: string,
    strategy: Strategy,
    options: {
      fewShotExamples?: { transcript: string; gold: ClinicalExtraction }[];
      maxRetries?: number;
      model?: string;
    } = {}
  ): Promise<ExtractionResult> {
    const startTime = Date.now();
    const attempts: any[] = [];
    let lastError: string | null = null;
    let prediction: ClinicalExtraction | null = null;
    let isSchemaValid = false;
    
    const maxRetries = options.maxRetries ?? 3;
    const model = options.model || "claude-haiku-4-5-20251001";

    // Fallback for development without an API key
    if (!this.client || model === "mock") {
      return this.getMockResponse(transcript, startTime);
    }

    for (let i = 0; i < maxRetries; i++) {
      const attemptStart = Date.now();
      try {
        const response = await this.client.messages.create({
          model: model,
          max_tokens: 4096,
          system: this.getSystemPrompt(strategy),
          messages: this.buildMessages(transcript, strategy, options.fewShotExamples, lastError),
          tools: [
            {
              name: "output_clinical_extraction",
              description: "Structured extraction of clinical data",
              input_schema: ClinicalExtractionSchema as any,
            },
          ],
          tool_choice: { type: "tool", name: "output_clinical_extraction" },
        });

        const toolUse = response.content.find((c) => c.type === "tool_use") as Anthropic.ToolUseBlock;
        const validation = ClinicalExtractionSchema.safeParse(toolUse.input);

        attempts.push({
          duration: Date.now() - attemptStart,
          tokens: response.usage,
          success: validation.success
        });

        if (validation.success) {
          prediction = validation.data;
          isSchemaValid = true;
          break;
        } else {
          lastError = validation.error.message;
        }
      } catch (err: any) {
        attempts.push({ error: err.message, duration: Date.now() - attemptStart });
        lastError = err.message;
      }
    }

    return {
      prediction,
      isSchemaValid,
      trace: { attempts, strategy },
      durationMs: Date.now() - startTime,
    };
  }

  private async getMockResponse(transcript: string, startTime: number): Promise<ExtractionResult> {
    // Simulate network latency
    await new Promise(r => setTimeout(r, 800));
    
    return {
      prediction: {
        chief_complaint: "Patient reports symptoms mentioned in transcript (" + transcript.slice(0, 20) + "...)",
        vitals: { bp: "120/80", hr: 72, temp_f: 98.6, spo2: 98 },
        medications: [],
        diagnoses: [{ description: "Clinical evaluation pending", icd10: "Z00.00" }],
        plan: ["Routine follow-up"],
        follow_up: { interval_days: 7, reason: "Monitoring" }
      },
      isSchemaValid: true,
      trace: { attempts: [{ mock: true }], strategy: "mock" },
      durationMs: Date.now() - startTime
    };
  }

  private getSystemPrompt(strategy: Strategy): string {
    const base = "Extract structured JSON data from clinical transcripts.";
    if (strategy === "cot") return `${base} Think step-by-step to ensure accuracy.`;
    return base;
  }

  private buildMessages(transcript: string, strategy: string, examples?: any[], error?: string | null): any[] {
    const messages: any[] = [];
    if (error) {
      messages.push({ role: "user", content: `The previous output failed validation: ${error}. Please fix and retry.\n\nTranscript: ${transcript}` });
    } else {
      messages.push({ role: "user", content: `Transcript: ${transcript}` });
    }
    return messages;
  }
}
