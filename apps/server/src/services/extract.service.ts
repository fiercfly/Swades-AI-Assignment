import { LLMService } from "@test-evals/llm";
import { Strategy, ClinicalExtraction } from "@test-evals/shared";

export class ExtractService {
  private llm = new LLMService();

  async extract(transcript: string, strategy: Strategy, model?: string) {
    return this.llm.extract(transcript, strategy, { model });
  }
}
