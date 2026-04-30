import { auth } from "@test-evals/auth";
import { env } from "@test-evals/env/server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { RunnerService } from "./services/runner.service";
import { db, runs, caseResults } from "@test-evals/db";
import { eq, desc } from "drizzle-orm";
import { streamSSE } from "hono/streaming";

const app = new Hono();
const runner = new RunnerService();

app.use(logger());
app.use(
  "/*",
  cors({
    origin: (origin) => origin, // Allow all for dev
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));

app.get("/", (c) => {
  return c.text("HEALOSBENCH API - Operational");
});

// Runs API
app.get("/api/v1/runs", async (c) => {
  const allRuns = await db.select().from(runs).orderBy(desc(runs.createdAt));
  return c.json(allRuns);
});

app.post("/api/v1/runs", async (c) => {
  const body = await c.req.json();
  const { strategy, model } = body;
  const runId = await runner.startRun(strategy, model);
  return c.json({ runId });
});

app.get("/api/v1/runs/:id", async (c) => {
  const id = c.req.param("id");
  const [run] = await db.select().from(runs).where(eq(runs.id, id)).limit(1);
  if (!run) return c.json({ error: "Not found" }, 404);
  return c.json(run);
});

app.get("/api/v1/runs/:id/cases", async (c) => {
  const id = c.req.param("id");
  const results = await db.select().from(caseResults).where(eq(caseResults.runId, id));
  return c.json(results);
});

app.post("/api/v1/runs/:id/resume", async (c) => {
  const id = c.req.param("id");
  await runner.resumeRun(id);
  return c.json({ success: true });
});

app.get("/api/v1/runs/:id/stream", async (c) => {
  const id = c.req.param("id");
  return streamSSE(c, async (stream) => {
    while (true) {
      const progress = runner.getProgress(id);
      if (!progress) {
        // Run might have finished or not started
        const [run] = await db.select().from(runs).where(eq(runs.id, id)).limit(1);
        if (run?.status === "completed") {
          await stream.writeSSE({ data: JSON.stringify({ status: "completed" }), event: "done" });
          break;
        }
        await stream.sleep(1000);
        continue;
      }
      await stream.writeSSE({
        data: JSON.stringify(progress),
        event: "progress",
      });
      if (progress.progress === progress.total) break;
      await stream.sleep(1000);
    }
  });
});

const port = 8787;
console.log(`Server is running on port ${port}`);

export default {
  port,
  fetch: app.fetch,
};
