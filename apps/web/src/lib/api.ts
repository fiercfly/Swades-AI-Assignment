export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8787";

export async function fetchRuns() {
  const res = await fetch(`${API_URL}/api/v1/runs`);
  return res.json();
}

export async function fetchRun(id: string) {
  const res = await fetch(`${API_URL}/api/v1/runs/${id}`);
  return res.json();
}

export async function fetchRunCases(id: string) {
  const res = await fetch(`${API_URL}/api/v1/runs/${id}/cases`);
  return res.json();
}

export async function startRun(strategy: string, model: string) {
  const res = await fetch(`${API_URL}/api/v1/runs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ strategy, model }),
  });
  return res.json();
}

export async function resumeRun(id: string) {
  const res = await fetch(`${API_URL}/api/v1/runs/${id}/resume`, {
    method: "POST",
  });
  return res.json();
}
