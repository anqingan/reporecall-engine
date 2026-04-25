# RepoRecall Engine 实现说明

这份文档用自然语言解释当前 RepoRecall Engine 的实现。它面向需要理解、扩展或重写项目的人，目标是让读者不必从每个源码文件开始反推系统逻辑。

## 产品意图

RepoRecall Engine 是一个面向代码智能体的本地长期记忆平台。它应该运行在 Claude Code、Codex 等工具旁边，观察它们的工作过程，按仓库存储记忆，并通过 daemon、REST API、MCP-style tools、hook adapters 和本地 dashboard 把记忆重新提供给智能体和用户。

当前仓库实现的是第一版 infra-focused MVP。它还没有真正的 `iii-sdk` worker、Python analysis sidecar、vector search 或 production MCP transport。当前实现先在本地复刻同样的架构形状：runtime registry 接收具名 `mem::*` functions，HTTP routes 触发这些 functions，所有持久状态落到 file-based SQLite。

最重要的设计原则是 repo isolation。每条 durable memory record 都属于某一个仓库。在 repo A 中形成的记忆，不应该自动污染 repo B。

## Runtime 形态

应用从 `src/index.ts` 启动。

启动过程做四件事：

1. 从环境变量解析 daemon 端口和 SQLite 数据库路径。
2. 创建 SQLite database，并执行 schema initialization。
3. 创建 `RuntimeRegistry`。
4. 注册 repo、memory、replay functions，然后启动 HTTP server。

`src/runtime.ts` 中的 `RuntimeRegistry` 是当前本地版本对 iii-engine function layer 的替代实现。它允许代码按名字注册 functions，然后通过 `runtime.trigger(name, payload)` 调用。function names 故意使用 iii-style 的命名，例如 `mem::repo::import`、`mem::session::start`、`mem::episodic::compact-session`。

这个形状让项目以后更容易迁移到真正的 iii-engine worker。业务逻辑已经在具名 functions 后面，而不是直接写在 HTTP routes 或 UI 代码里。

## 进程与模块边界

当前 MVP 有这些逻辑模块：

- `src/daemon/server.ts`：HTTP server、REST routes、MCP-style routes、dashboard route。
- `src/runtime.ts`：function registry 和 trigger mechanism。
- `src/state/db.ts`：SQLite wrapper。
- `src/state/schema.ts`：database schema。
- `src/state/rows.ts`：SQL row shapes 和 public TypeScript records 之间的转换。
- `src/functions/repo.ts`：repo import、repo overview、dashboard snapshot。
- `src/functions/memory.ts`：session lifecycle、observations、context、episodic compaction、semantic/procedural promotion、wiki update。
- `src/functions/replay.ts`：timeline、replay、wiki reads。
- `src/mcp/server.ts`：MCP-style tool list 和 tool dispatch。
- `src/hooks/*.ts`：把事件 POST 到 daemon 的简单 hook adapters。
- `src/viewer/document.ts`：server-rendered local dashboard。

这个拆分保持得很简单。HTTP server 负责 routing 和 response formatting。functions 负责行为。state layer 负责持久化。viewer 只渲染 functions 返回的状态。

## 本地状态模型

状态通过 Node 24 的 experimental `node:sqlite` 模块存入 SQLite。数据库路径默认是 `./data/reporecall.db`，也可以通过 `REPORECALL_DB_PATH` 覆盖。

schema 有七张表：

- `repos`：每个导入仓库一行。
- `sessions`：每个 repo 内的一次 agent session。
- `observations`：session 期间捕获的 working-memory events。
- `episodes`：session 结束后生成的 compacted summaries。
- `semantic_facts`：durable repo facts 和 decisions。
- `procedural_patterns`：repo-specific working procedures。
- `wiki_pages`：生成的 project wiki pages。

数据库列名使用 snake_case。公开 TypeScript types 使用 camelCase。`src/state/rows.ts` 中的 conversion layer 用来显式维护这个边界，避免 raw SQL rows 泄漏到其他代码层。

## Memory Tiers

原始计划描述了 Working、Episodic、Semantic、Procedural 四层 memory。当前 MVP 已经从结构上实现了这四层。

Working memory 由 `observations` 表表示。每条 observation 捕获一个 session event，例如 tool result，包含 `eventType`、`title`、`content`、可选 metadata 和 timestamps。`mem::working::get-session-context` 会用 Working memory 构建当前 session 的短上下文。

Episodic memory 由 `episodes` 表表示。session 结束时，`mem::episodic::compact-session` 会读取该 session 的所有 observations，用启发式方法提取 key files 和 failed attempts，然后写入一个 episode。episode 记录 task title、summary、key files、failed attempts、final outcome 和创建时间。

Semantic memory 由 `semantic_facts` 表表示。repo import 会从文件结构生成初始 semantic facts，例如 detected stack 和 auth/test 相关入口。session compaction 也会把 final outcome 提升成 decision-style semantic fact。

Procedural memory 由 `procedural_patterns` 表表示。当前 MVP 在每次 session compaction 时写入或更新一个基础的 session-closeout procedure。它证明了存储和 update model，但还不会从大量 sessions 中推断复杂 procedures。

## 主要数据流

### Repo Import

Repo import 从 `POST /api/repos/import` 或 `mem::repo::import` 开始。

输入是本地 `rootPath` 和可选 alias。function 会验证该路径是否是可读目录，然后扫描 top-level files 和一小批有意义的 source/config/doc files。它会通过 `package.json`、`tsconfig.json`、`pyproject.toml`、`go.mod`、`Cargo.toml` 等已知文件检测轻量 stack summary。

扫描完成后，function 会 upsert repo row，清理 import-derived semantic facts，写入新的 semantic facts，并生成初始 `overview` wiki page。这样 repo 一导入，dashboard 就有可展示的信息。

### Session Start

Session start 来自 `POST /api/sessions/start`、`session-start` hook 或直接 function trigger。

function 会验证 `repoId` 和 `agentName`，确认 repo 存在，然后写入一条 active session row。session 会保存 agent name 和可选 task title。后续 observations 都会挂到这个 session ID。

### Observation Capture

Observations 来自 `POST /api/observe`、`post-tool-use` hook 或直接 function trigger。

function 会验证 repo/session identity、event type、title 和 content，然后写入 observation row。metadata 以 JSON 存储。目前更高层逻辑主要使用 metadata 中的 `files` 字段，用来构建 key-file list 和 repo overview file hit counts。

### Session End And Compaction

Session end 来自 `POST /api/sessions/end`、`session-end` hook 或直接 function trigger。

function 会读取 session 及其 observations。它从 observation metadata 和 content 中提取 key files，通过失败/error 关键词识别 failed attempts，然后创建 compact episode。之后它会把 session 标记为 completed，从 final outcome 写入 semantic fact，更新 procedural pattern，并重新生成主 `wiki` page。

这是当前项目最重要的 memory pipeline：

`observations -> episode -> semantic fact -> procedural pattern -> wiki page`

### Context Retrieval

Context retrieval 来自 `POST /api/context` 或 `repo_memory_recall` MCP-style tool。

function 会读取 recent semantic facts、recent episodes 和当前 session 的 recent observations。它返回一个 compact natural-language block，包含 repo facts、recent episodes、current session trail 和可选 query text。

这还不是 hybrid retrieval。目前没有 BM25/vector/graph ranking。当前输出是 deterministic 和 recency-based。

### Timeline And Replay

Timeline 来自 `GET /api/repos/:repoId/timeline` 或 `repo_memory_recent_timeline`。

它把 repo import events、observations、episodes、semantic facts 和 procedural patterns 合并为一个 reverse-chronological list。这样 dashboard 可以展示 memories 是如何形成的。

Replay 来自 `GET /api/sessions/:sessionId/replay` 或 `repo_memory_session_replay`。

它返回 raw session row、按时间排序的 observations 和 parsed metadata，以及 compacted episode。它是未来 fuller session inspector 的起点。

## Error Handling

公开边界使用 `src/shared/errors.ts` 中的 `ClientError` 处理预期内的 bad input。例如缺失 `repoId`、不可读 repo path、未知 session 都应该变成可控的 400 或 404 response，而不是 generic 500。

非预期错误仍然返回 500。这样既方便本地调试，也避免普通用户输入错误看起来像 server failure。

## 当前限制

当前 MVP 有意没有实现完整计划中的若干部分：

- 它是 iii-engine-inspired，但还没有接入 `iii-sdk`。
- MCP 通过 HTTP tool routes 暴露，不是完整 stdio/SSE MCP server。
- Retrieval 是 recency/context based，不是 hybrid search。
- Semantic 和 procedural extraction 是启发式的。
- Dashboard 是 server-rendered HTML，不是完整 Next.js product surface。
- Hooks 只覆盖 session start、post tool use 和 session end。
- 还没有 auth、audit log、retention policy、privacy redaction 或 governance UI。

这些缺口在 `docs/PLAN_COVERAGE.md` 中持续跟踪。

## 扩展策略

后续实现应该保持当前边界。

第一步，用 analysis sidecar 或本地 indexing module 替换启发式 repo scanning。该模块应该返回 structured results，但 durable writes 仍然通过 `mem::*` functions 完成。

第二步，加入真正的 retrieval。可行路径是先对 observations/episodes/wiki 做 lexical search，再加 vector embeddings，最后加 graph-assisted reranking。

第三步，用真实 MCP transport 替换 HTTP MCP-style surface，同时保持现有 tool names 和 function triggers。

第四步，在 memory store 变大之前加入 governance。supersede、verify、redact、delete 和 retention workflows 必须显式存在，因为长期 repo memory 如果只能 append，会越来越难信任。
