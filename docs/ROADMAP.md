# 实现路线图

这份 roadmap 说明如何从当前 MVP 演进到原始 RepoRecall Engine 完整计划。

## Phase 1：稳定本地 Runtime

目标：让当前 daemon 成为可靠的本地产品。

工作项：

- 用 route table 替换手写 route branches。
- 添加 request body size limits。
- 通过 bearer token 或 Unix socket 添加 local auth。
- 添加 structured logging。
- 为每个 write 添加 audit records。
- 添加 migrations，而不是只有 `CREATE TABLE IF NOT EXISTS`。
- 增加 REST status codes 和 malformed input 的测试。

原因：

当前 MVP 可以运行，但长期本地工具需要可预测的 failure behavior，然后再继续叠加 memory features。

## Phase 2：真实 Repo Indexing

目标：用有用的代码智能替换轻量扫描。

工作项：

- 添加 Python 或 TypeScript analysis service。
- 解析 file tree、package metadata、imports、tests 和 key entrypoints。
- 把 code 和 docs 切成 searchable units。
- 存储 file chunks 和 source references。
- 跟踪 file fingerprints，让 re-import 只更新变更文件。

原因：

当产品真正理解 repo，而不仅仅是记录 sessions 时，价值才会明显。

## Phase 3：Hybrid Retrieval

目标：让 memory recall 真的可用。

工作项：

- 对 episodes、semantic facts、wiki pages 和 file chunks 添加 lexical search。
- 添加 local embeddings 和 vector index persistence。
- 为 module relationships 添加 graph-assisted reranking。
- 为每个结果返回 source attribution。
- 为 repo overview、file history、task resume、bug replay、decision lookup 添加 query routing。

原因：

当前 context builder 是 recency-based。它能证明接口，但不能替代真正的代码检索。

## Phase 4：完整 Agent Integrations

目标：干净接入 Claude Code 和 Codex。

工作项：

- 实现真正的 MCP stdio/SSE transport。
- 为 Claude Code 和 Codex 构建 install helpers。
- 支持更多 hook event types：prompt submit、pre tool use、failure、task completed、notification、session end。
- 把 agent-specific payloads 归一化成稳定内部 event types。
- 添加 opt-in context injection controls。

原因：

平台应该是 agent-agnostic。agent-specific formats 应该放在 adapters，不应该进入 memory logic。

## Phase 5：Governance And Trust

目标：让长期记忆可信。

工作项：

- 添加 fact verification。
- 添加 supersede/stale/suppress flows。
- 添加 delete 和 retention policies。
- 添加 secret redaction。
- 添加 source-level audit trail。
- 在 UI 中加入 semantic 和 procedural promotions 的 approval controls。

原因：

不能被检查和纠正的 memory，最终会变成风险。

## Phase 6：Product Dashboard

目标：把 local viewer 变成完整 product surface。

工作项：

- 用真正的 frontend app 替换 server-rendered HTML。
- 添加 workspace、repo overview、timeline、replay、wiki、settings、governance 等独立页面。
- 为 facts 和 wiki pages 添加 source drilldown。
- 添加 replay diffing 和 task continuation views。
- 为 confidence、stale facts、source strength 添加 visual indicators。

原因：

Dashboard 是人类信任和管理 memory system 的入口。它不能只是附属物。

## Phase 7：iii-engine Migration

目标：让 control plane 对齐原始 iii-engine 计划。

工作项：

- 用 `iii-sdk` worker registration 替换 `RuntimeRegistry`。
- 通过 `sdk.registerFunction` 注册所有 functions。
- 在合适位置把 REST routes 注册成 iii-engine HTTP triggers。
- 如果目标环境可用，把 state access 移到 iii-engine StateModule。
- 尽量保持现有 function names 和 payload shapes。

原因：

当前 MVP 保留了 iii-style boundaries。只要继续保持这些边界，迁移应该主要是机械替换。
