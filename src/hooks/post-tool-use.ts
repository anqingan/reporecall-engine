#!/usr/bin/env node

const baseUrl = process.env.REPORECALL_URL || "http://127.0.0.1:4310";

async function main() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  const data = raw ? JSON.parse(raw) : {};
  const payload = {
    repoId: data.repo_id,
    sessionId: data.session_id,
    eventType: "post_tool_use",
    title: data.tool_name || "tool call",
    content: typeof data.tool_output === "string" ? data.tool_output : JSON.stringify(data.tool_output || {}),
    metadata: {
      files: Array.isArray(data.files) ? data.files : [],
      toolInput: data.tool_input ?? null,
    },
  };
  await fetch(`${baseUrl}/api/observe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(3000),
  }).catch(() => undefined);
}

main();
