# RepoRecall Engine

RepoRecall Engine 是一个面向代码智能体的本地长期记忆平台 MVP。它运行一个 daemon，通过 HTTP 暴露一组 MCP-compatible 的工具接口，把按仓库隔离的记忆存入 file-based SQLite，并提供一个轻量 dashboard，用于查看 replay、overview 和 wiki。

## 已实现内容

- 带 REST API 和 MCP-style tool endpoint 的本地 daemon
- 基于 `node:sqlite` 的 file-based SQLite 状态存储
- 仓库导入和仓库 overview 生成
- Working、Episodic、Semantic、Procedural 四层 memory 结构
- session start、observation ingest、session-end compaction
- Project wiki materialization
- Timeline 和 replay endpoints
- 轻量 dashboard/viewer
- `session-start`、`post-tool-use`、`session-end` hook adapters

## 运行

```bash
npm install
npm run dev
```

当前 MVP 依赖 Node 24 的原生 TypeScript stripping：

```bash
node --experimental-strip-types src/index.ts
```

环境变量：

- `REPORECALL_PORT`：daemon 端口，默认 `4310`
- `REPORECALL_DB_PATH`：SQLite 文件路径，默认 `./data/reporecall.db`
- `REPORECALL_URL`：hook scripts 使用的 base URL，默认 `http://127.0.0.1:4310`

## 主要 endpoints

- `GET /healthz`
- `GET /api/repos`
- `POST /api/repos/import`
- `GET /api/repos/:repoId/overview`
- `GET /api/repos/:repoId/timeline`
- `GET /api/repos/:repoId/wiki`
- `POST /api/sessions/start`
- `POST /api/observe`
- `POST /api/sessions/end`
- `POST /api/context`
- `GET /mcp/tools`
- `POST /mcp/tools/call`

## 说明

当前实现是在架构层面参考 iii-engine 风格：registry-based functions、类似 trigger 的 HTTP routing、repo-scoped state、pipeline-oriented memory promotion。它还没有接入 `iii-sdk`，也不是一个真正的 iii-engine worker process。

完整 plan 和当前 MVP 的差距见 [docs/PLAN_COVERAGE.md](docs/PLAN_COVERAGE.md)。

## 详细文档

- [实现说明](docs/IMPLEMENTATION_GUIDE.md)：用自然语言完整解释当前实现。
- [架构说明](docs/ARCHITECTURE.md)：层次、模块边界、请求路径和依赖方向。
- [数据模型](docs/DATA_MODEL.md)：SQLite tables、record 含义和 row mapping。
- [Memory Pipeline](docs/MEMORY_PIPELINE.md)：Working、Episodic、Semantic、Procedural、wiki 和 context flow。
- [API 与集成](docs/API_AND_INTEGRATIONS.md)：REST endpoints、MCP-style tools、hooks 和安全说明。
- [运行手册](docs/RUNBOOK.md)：如何运行、测试、检查和调试 MVP。
- [Roadmap](docs/ROADMAP.md)：从当前 MVP 演进到完整原始 plan 的具体路径。
