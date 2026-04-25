# Plan 覆盖度

这份文档记录当前仓库对原始 RepoRecall Engine / Code Memory OS 计划的实现程度。

## 已实现

- 带 REST endpoints 和 dashboard route 的本地 daemon entrypoint。
- 参考 iii-engine function/trigger pattern 的 registry-style `mem::*` functions。
- 使用 Node 24 `node:sqlite` 的 file-based SQLite state。
- repo、sessions、observations、episodes、semantic facts、procedural patterns、wiki pages 的 repo-scoped records。
- repo import，包含 lightweight stack detection 和初始 semantic/wiki materialization。
- Working memory append 和 context retrieval。
- session-end episodic compaction。
- 从 imported repo metadata 和 completed session outcomes 进行基础 semantic promotion。
- 为 session closeout 做基础 procedural pattern tracking。
- MCP-style HTTP tool listing 和 tool calls。
- session start、post tool use、session end 的 hook adapters。
- Replay、timeline、repo overview、wiki read paths。
- 覆盖主 repo/session/memory pipeline 和 invalid repo/session paths 的 smoke tests。

## 部分实现

- Dashboard：当前是 server-rendered local viewer，不是完整 Next.js dashboard。
- iii-engine alignment：当前是 iii-style naming 和 flow 的本地 registry，还没有接入 `iii-sdk` 或真正的 iii-engine worker process。
- Memory tiers：四层结构都存在，但 semantic/procedural extraction 仍是 heuristic，不是 LLM-assisted 或 sidecar-driven。
- MCP：当前是 HTTP-compatible tool surface，不是完整 stdio/SSE MCP transport。
- Hooks：只存在最小 adapters，计划中的完整 event set 还没有覆盖。

## 尚未实现

- Python analysis sidecar。
- BM25 + vectors + graph rerank 的 hybrid retrieval。
- Embeddings、vector index persistence、code chunk search。
- 真正的 Claude Code / Codex install helpers。
- Governance UI、audit log、privacy policy controls、retention、supersede/verify workflows。
- prompts、tool calls、tool results、generated context 的完整 replay。
- REST auth、CORS policy、多用户/team isolation。
- Production TypeScript build pipeline；当前 runtime 使用 Node 24 native TypeScript stripping。

## 质量说明

- 当前代码是一个结构完整的 MVP skeleton，不是完整产品计划的全量实现。
- 下一步最重要的工程工作，是在保留当前 repo-scoped state model 的前提下，用真正的本地 analysis/indexing layer 替换 heuristic retrieval 和 extraction。
