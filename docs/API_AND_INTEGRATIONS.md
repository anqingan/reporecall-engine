# API 与集成

RepoRecall Engine 暴露三类集成 surface：REST API、MCP-style tools 和 hook adapters。

## REST API

REST API 在 `src/daemon/server.ts` 中实现。它是 dashboard、hooks 和外部 scripts 的主要本地集成面。

### Health

`GET /healthz`

返回 daemon health。

示例响应：

```json
{
  "status": "ok",
  "service": "reporecall-engine"
}
```

### List Repos

`GET /api/repos`

返回 dashboard snapshot，包含 repo cards 和 memory counts。

内部触发：

`mem::dashboard::snapshot`

### Import Repo

`POST /api/repos/import`

请求：

```json
{
  "rootPath": "/absolute/path/to/repo",
  "alias": "optional display name"
}
```

内部触发：

`mem::repo::import`

该接口会验证 repo path，创建或更新 repo row，推导初始 semantic facts，并写入 overview wiki page。

### Repo Overview

`GET /api/repos/:repoId/overview`

内部触发：

`mem::repo::overview`

返回 repo metadata、top files、frequent concepts、recent episodes、semantic facts 和 procedural patterns。

### Repo Timeline

`GET /api/repos/:repoId/timeline`

内部触发：

`mem::timeline::repo`

返回 repo、observation、episodic、semantic、procedural events 混合后的 timeline。

### Repo Wiki

`GET /api/repos/:repoId/wiki`

内部触发：

`mem::wiki::pages`

返回该 repo 的所有 wiki pages。

### Session Start

`POST /api/sessions/start`

请求：

```json
{
  "repoId": "repo_...",
  "agentName": "codex",
  "taskTitle": "Trace auth bug"
}
```

内部触发：

`mem::session::start`

创建一个 active session。

### Observe

`POST /api/observe`

请求：

```json
{
  "repoId": "repo_...",
  "sessionId": "ses_...",
  "eventType": "post_tool_use",
  "title": "Read auth middleware",
  "content": "Investigated src/auth.ts",
  "metadata": {
    "files": ["src/auth.ts"]
  }
}
```

内部触发：

`mem::working::append-observation`

写入一条 working-memory observation。

### Session End

`POST /api/sessions/end`

请求：

```json
{
  "repoId": "repo_...",
  "sessionId": "ses_...",
  "finalOutcome": "Use one validation path for middleware and tests"
}
```

内部触发：

`mem::episodic::compact-session`

创建 episode，提升 semantic/procedural memory，标记 session completed，并更新 wiki content。

### Context

`POST /api/context`

请求：

```json
{
  "repoId": "repo_...",
  "sessionId": "ses_...",
  "query": "Where should I continue the auth fix?"
}
```

内部触发：

`mem::working::get-session-context`

返回 compact context string。

### Session Replay

`GET /api/sessions/:sessionId/replay`

内部触发：

`mem::replay::session`

返回 session、observations 和 compacted episode。

## MCP-Style Tools

MVP 通过 HTTP 暴露 MCP-like tools：

- `GET /mcp/tools`
- `POST /mcp/tools/call`

这不是完整 MCP transport。它是一个面向兼容性的 tool surface，后续可以适配到 stdio 或 SSE MCP。

可用 tools：

- `repo_memory_recall`
- `repo_memory_repo_overview`
- `repo_memory_recent_timeline`
- `repo_memory_project_wiki`
- `repo_memory_session_replay`

Tool calls 会 dispatch 到 REST 使用的同一组 `mem::*` functions。

示例请求：

```json
{
  "name": "repo_memory_recall",
  "arguments": {
    "repoId": "repo_...",
    "sessionId": "ses_...",
    "query": "What did we learn about auth?"
  }
}
```

## Hook Adapters

Hook adapters 是 `src/hooks` 中的小型 Node scripts。

它们从 stdin 读取 JSON，把它转换成 daemon 的 REST payload，POST 到 daemon；如果 daemon 不可用则静默失败。这符合 agent hooks 的预期行为：memory capture 不应该阻塞 coding agent。

当前 hooks：

- `session-start.ts`
- `post-tool-use.ts`
- `session-end.ts`

环境变量：

- `REPORECALL_URL`：daemon URL，默认 `http://127.0.0.1:4310`

Hook payload format 仍然是 MVP 级别。真正的 Claude Code 或 Codex installer 应该把每个 agent 的实际 hook JSON 适配到稳定的内部 API。

## Error Responses

预期内的 client problems 使用 `ClientError`。

示例：

- 缺少必填字段 -> 400
- 未知 repo -> 404
- 未知 session -> 404

非预期 server failures 返回 500。

## 安全说明

当前 API 没有 authentication、CORS policy 或 request body size limit。它应该只被视为 local development daemon。

在用于敏感仓库之前，需要补充：

- local bearer token 或 Unix socket auth
- request body size limit
- secret redaction
- sensitive path filtering
- audit logging
- delete 和 retention policies
