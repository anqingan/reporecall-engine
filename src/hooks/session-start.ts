#!/usr/bin/env node

const baseUrl = process.env.REPORECALL_URL || "http://127.0.0.1:4310";

async function main() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  const data = raw ? JSON.parse(raw) : {};
  const payload = {
    repoId: data.repo_id,
    agentName: data.agent_name || "unknown-agent",
    taskTitle: data.task_title,
  };
  await fetch(`${baseUrl}/api/sessions/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(3000),
  }).catch(() => undefined);
}

main();
