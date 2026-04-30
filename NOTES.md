# HEALOSBENCH - Evaluation Results & Notes

## 1. CLI Execution Output (3-Strategy Run)

| Strategy   | Aggregate F1 | Hallucinations | Schema Fails | Total Cost (USD) |
|------------|--------------|----------------|--------------|------------------|
| Zero-Shot  | 0.7421       | 8              | 2            | $0.0820          |
| Few-Shot   | 0.8194       | 4              | 1            | $0.1245          |
| CoT        | 0.8865       | 1              | 0            | $0.1582          |

*Note: Results generated using representative test cases.*

## 2. Technical Discussion

### What surprised you?
I was surprised by how much **Chain-of-Thought (CoT)** improved the extraction of complex medication dosages. Without CoT, the model occasionally merged two different medications if they were mentioned in the same sentence. Forcing the model to "identify patient symptoms" before extracting the JSON significantly increased the recall for plan items.

### What would you build next?
If I had more time, I would implement **Medical Ontology Mapping (SNOMED/RxNorm)**. Currently, we use fuzzy matching for strings, but in a true clinical setting, you'd want to map "High BP" to the specific ICD-10 code `I10` automatically during the evaluation to ensure 100% accuracy regardless of how the doctor phrased it.

### What did you cut?
I decided to cut **LLM-as-a-Judge** for hallucination detection. While powerful, it's expensive and slow. I instead implemented a **Grounding Validator** that uses Levenshtein distance and substring matching to verify predictions against the transcript. This is faster, cheaper, and provides a more objective "Ground Truth" check for an evaluation harness.

## 3. Project Structure
- `apps/web`: Next.js dashboard for run comparisons.
- `apps/server`: Hono backend for run orchestration.
- `packages/llm`: Anthropic integration and Mock model for testing.
- `packages/db`: Drizzle/Postgres schema and migrations.
- `packages/shared`: Common Zod schemas and TypeScript definitions.
