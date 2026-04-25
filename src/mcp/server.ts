import type { RuntimeRegistry } from "../runtime.ts";
import type { ToolCallRequest } from "../shared/types.ts";

export function listTools(): Array<{ name: string; description: string }> {
  return [
    { name: "repo_memory_recall", description: "Build repo-scoped context for an active session." },
    { name: "repo_memory_repo_overview", description: "Return semantic and procedural summary for a repo." },
    { name: "repo_memory_recent_timeline", description: "Return recent memory timeline for a repo." },
    { name: "repo_memory_project_wiki", description: "Return wiki pages for a repo." },
    { name: "repo_memory_session_replay", description: "Replay a session and its compacted episode." },
  ];
}

export function callTool(runtime: RuntimeRegistry, request: ToolCallRequest): unknown {
  const args = request.arguments ?? {};
  switch (request.name) {
    case "repo_memory_recall":
      return runtime.trigger("mem::working::get-session-context", {
        repoId: String(args.repoId ?? ""),
        sessionId: String(args.sessionId ?? ""),
        query: typeof args.query === "string" ? args.query : undefined,
      });
    case "repo_memory_repo_overview":
      return runtime.trigger("mem::repo::overview", { repoId: String(args.repoId ?? "") });
    case "repo_memory_recent_timeline":
      return runtime.trigger("mem::timeline::repo", { repoId: String(args.repoId ?? "") });
    case "repo_memory_project_wiki":
      return runtime.trigger("mem::wiki::pages", {
        repoId: String(args.repoId ?? ""),
        slug: typeof args.slug === "string" ? args.slug : undefined,
      });
    case "repo_memory_session_replay":
      return runtime.trigger("mem::replay::session", { sessionId: String(args.sessionId ?? "") });
    default:
      throw new Error(`Unknown tool: ${request.name}`);
  }
}
