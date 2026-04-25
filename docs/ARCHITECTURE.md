# 架构说明

RepoRecall Engine 围绕一个简单的 control-plane 思路组织：所有有意义的行为都是一个具名 function，所有外部 surface 都调用这些 functions。当前代码使用本地 `RuntimeRegistry`；未来 iii-engine 版本可以用 `iii-sdk` 的 registration 和 `sdk.trigger()` 替换该 registry，而不改变产品概念。

## 系统分层

当前实现有四层。

Integration layer：

- Hook adapters 接收 agent events，并把它们发送给 REST endpoints。
- MCP-style tools 让 agent 可以检索 memory、repo overview、timeline、wiki pages 和 session replay。

Runtime layer：

- `RuntimeRegistry` 保存具名 functions。
- `registerRepoFunctions`、`registerMemoryFunctions`、`registerReplayFunctions` 挂载具体行为。
- Function names 使用 `mem::*` namespace，以保留计划中的 iii-engine 风格。

State layer：

- SQLite 存储所有 durable records。
- daemon 启动时自动执行 schema setup。
- `rows.ts` 把 SQL row shapes 映射成 public TypeScript shapes。

Product surface layer：

- REST endpoints 为外部 clients 和 viewer 暴露数据。
- Dashboard 由 `src/viewer/document.ts` 渲染。
- Viewer 目前是 server-rendered HTML，并带一个很小的 inline script，用于 repo import 和 overview navigation。

## 请求路径

一次典型请求会经过以下路径：

1. 外部 caller 发送 HTTP request。
2. `src/daemon/server.ts` 匹配 route。
3. route 在需要时读取并解析 request body。
4. route 调用 `runtime.trigger(functionName, payload)`。
5. function 校验输入、读写 SQLite，并返回 typed result。
6. route 将结果序列化为 JSON，或渲染成 HTML。

HTTP server 应该保持轻薄。业务逻辑属于 functions。

## 为什么需要 Registry

对一个很小的 Node app 来说，registry 并非必要。但对这个项目有价值，因为它模拟了目标 iii-engine 形态。

如果没有 registry，REST handlers 很可能会直接调用 database code。这样以后迁移到 iii-engine 会更贵。有了 registry，迁移路径更清楚：

- `runtime.registerFunction(...)` 变成 `sdk.registerFunction(...)`。
- `runtime.trigger(...)` 变成 `sdk.trigger(...)`。
- HTTP route registration 可以逐步迁移成 iii-engine triggers。

当前 registry 也让测试更简单，因为 tests 可以直接实例化 database 和 functions，而不需要启动 HTTP server。

## 模块职责

`src/index.ts` 是 composition root。它把 database、runtime、functions 和 server 组装起来。

`src/daemon/server.ts` 负责 HTTP concerns。它应该校验 routes、解析 JSON、把已知 client errors 映射成 HTTP status codes，并避免直接写 SQL。

`src/functions/repo.ts` 负责 repo-level behavior：import、dashboard snapshot 和 overview。

`src/functions/memory.ts` 负责 session 和 memory behavior：session start、observation append、context retrieval、session compaction、semantic promotion、procedural update 和 wiki materialization。

`src/functions/replay.ts` 负责 read-only inspection：timeline、replay 和 wiki reads。

`src/mcp/server.ts` 把 tool names 翻译成 function triggers。tool layer 故意保持很薄。

`src/state/db.ts` 包装 SQLite。它不理解业务概念。

`src/state/schema.ts` 声明 storage tables。

`src/state/rows.ts` 是 database row names 和 public TypeScript models 之间的边界。

`src/shared/types.ts` 定义 public application types。

`src/shared/errors.ts` 定义 controlled client errors。

`src/shared/utils.ts` 放小型 pure helpers，例如 ID generation、JSON parsing、tokenization、HTML escaping 和 stack summary detection。

## 依赖方向

依赖应该持续向内流动：

- HTTP、hooks、MCP、viewer 可以依赖 shared types 和 runtime functions。
- Functions 可以依赖 state 和 shared utilities。
- State 不应该依赖 functions、MCP、hooks 或 viewer。
- Shared types 和 utilities 应保持低层。

这样可以让代码保持可读，也能更容易替换某个 surface，例如 dashboard 或 MCP transport，而不重写 memory behavior。

## 生产化缺口

当前架构适合 MVP 和本地 demo。生产架构需要补充：

- 真正的 iii-engine worker lifecycle。
- 真正的 MCP transport。
- Auth 和 local secret handling。
- Request body size limits。
- CORS policy。
- Audit logging。
- 用于 indexing、verification、decay、retention 的 background jobs。
- 带独立 routes 和 state management 的更完整 frontend app。
