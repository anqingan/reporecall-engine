import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { callTool, listTools } from "../mcp/server.ts";
import { renderDashboardPage } from "../viewer/document.ts";
import type {
  ContextRequest,
  DashboardSnapshot,
  EndSessionInput,
  ImportRepoInput,
  ObserveInput,
  StartSessionInput,
  ToolCallRequest,
} from "../shared/types.ts";
import type { RuntimeRegistry } from "../runtime.ts";
import { ClientError } from "../shared/errors.ts";

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function notFound(res: ServerResponse): void {
  json(res, 404, { error: "not_found" });
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
  }
  return raw ? JSON.parse(raw) : {};
}

export function startServer(runtime: RuntimeRegistry, port: number): void {
  const server = createServer(async (req, res) => {
    const method = req.method ?? "GET";
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);
    const pathname = url.pathname;

    try {
      if (method === "GET" && pathname === "/healthz") {
        json(res, 200, { status: "ok", service: "reporecall-engine" });
        return;
      }

      if (method === "GET" && pathname === "/mcp/tools") {
        json(res, 200, { tools: listTools() });
        return;
      }

      if (method === "POST" && pathname === "/mcp/tools/call") {
        const body = await readBody(req);
        json(res, 200, { result: callTool(runtime, body as ToolCallRequest) });
        return;
      }

      if (method === "POST" && pathname === "/api/repos/import") {
        const body = await readBody(req);
        json(res, 201, runtime.trigger("mem::repo::import", body as ImportRepoInput));
        return;
      }

      if (method === "GET" && pathname === "/api/repos") {
        json(res, 200, runtime.trigger("mem::dashboard::snapshot", undefined));
        return;
      }

      if (method === "POST" && pathname === "/api/sessions/start") {
        const body = await readBody(req);
        json(res, 201, runtime.trigger("mem::session::start", body as StartSessionInput));
        return;
      }

      if (method === "POST" && pathname === "/api/observe") {
        const body = await readBody(req);
        json(res, 201, runtime.trigger("mem::working::append-observation", body as ObserveInput));
        return;
      }

      if (method === "POST" && pathname === "/api/sessions/end") {
        const body = await readBody(req);
        json(res, 200, runtime.trigger("mem::episodic::compact-session", body as EndSessionInput));
        return;
      }

      if (method === "POST" && pathname === "/api/context") {
        const body = await readBody(req);
        json(res, 200, runtime.trigger("mem::working::get-session-context", body as ContextRequest));
        return;
      }

      const repoOverviewMatch = pathname.match(/^\/api\/repos\/([^/]+)\/overview$/);
      if (method === "GET" && repoOverviewMatch) {
        json(res, 200, runtime.trigger("mem::repo::overview", { repoId: decodeURIComponent(repoOverviewMatch[1]) }));
        return;
      }

      const repoTimelineMatch = pathname.match(/^\/api\/repos\/([^/]+)\/timeline$/);
      if (method === "GET" && repoTimelineMatch) {
        json(res, 200, runtime.trigger("mem::timeline::repo", { repoId: decodeURIComponent(repoTimelineMatch[1]) }));
        return;
      }

      const repoWikiMatch = pathname.match(/^\/api\/repos\/([^/]+)\/wiki$/);
      if (method === "GET" && repoWikiMatch) {
        json(res, 200, runtime.trigger("mem::wiki::pages", { repoId: decodeURIComponent(repoWikiMatch[1]) }));
        return;
      }

      const replayMatch = pathname.match(/^\/api\/sessions\/([^/]+)\/replay$/);
      if (method === "GET" && replayMatch) {
        json(res, 200, runtime.trigger("mem::replay::session", { sessionId: decodeURIComponent(replayMatch[1]) }));
        return;
      }

      if (method === "GET" && pathname === "/") {
        const snapshot = runtime.trigger<DashboardSnapshot>("mem::dashboard::snapshot", undefined);
        const repoId = url.searchParams.get("repoId") ?? undefined;
        const overview = repoId ? runtime.trigger("mem::repo::overview", { repoId }) : null;
        const timeline = repoId ? runtime.trigger("mem::timeline::repo", { repoId }) : [];
        const wikiPages = repoId ? runtime.trigger("mem::wiki::pages", { repoId }) : [];
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(renderDashboardPage(snapshot, overview, timeline, wikiPages));
        return;
      }

      notFound(res);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const status = error instanceof ClientError ? error.statusCode : 500;
      json(res, status, { error: message });
    }
  });

  server.on("error", (error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[reporecall-engine] server error: ${message}`);
  });

  server.listen(port, "127.0.0.1", () => {
    console.log(`[reporecall-engine] listening on http://127.0.0.1:${port}`);
  });
}
