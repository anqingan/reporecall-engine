# Memory Pipeline

Memory pipeline 解释 raw agent activity 如何变成 durable repo knowledge。

## Pipeline Overview

当前 pipeline 是：

```text
repo import -> semantic facts -> overview wiki

session start -> observations -> session end -> episode
episode -> semantic decision fact
episode -> procedural pattern update
episode + semantic facts -> project wiki
```

这是目标 Working、Episodic、Semantic、Procedural lifecycle 的小型版本。

## Working Memory

Working memory 通过 observations 捕获。

创建 observation 时，需要 hook 或 API caller 发送：

- repo ID
- session ID
- event type
- title
- content
- optional metadata

实践中，目前最重要的 metadata 是 `files`，因为 key file extraction 和 repo overview statistics 都会使用它。

Working memory 不被视为最终事实。它是 session 期间发生事件的短期记录。当前实现为了 replay 和 compaction，把它持久化到 SQLite；但从概念上它仍然是 raw layer。

## Episodic Memory

Episodic memory 在 session 结束时创建。

`mem::episodic::compact-session` 会读取该 session 的每条 observation，并生成一个 episode。当前 compaction 逻辑是启发式的：

- Key files 来自 observation metadata，以及 content 中看起来像文件路径的字符串。
- Failed attempts 来自包含 `fail`、`error`、`exception`、`timeout` 等词的文本。
- Summary 由前几条 observation titles 生成。
- Final outcome 来自 caller，如果没有则使用通用 completion message。

Episode 是一次工作会话的 durable record。它回答：做了什么任务、什么内容重要、哪些尝试失败、最终结果是什么。

## Semantic Memory

Semantic memory 存储 repo facts。

MVP 中有两个 semantic sources。

Repo import source：

- 从 top-level files 检测到的技术栈。
- 如果存在匹配路径，则识别 auth-related entrypoint。
- 如果存在 test/spec 文件，则记录 testing footprint。

Session outcome source：

- 完成的 episode 会从 final outcome 创建一个 `decision` fact。
- 这个 fact 会引用 source episode 和 key files。

Semantic memory 的目标是成为 repo overview、context retrieval 和 wiki pages 使用的稳定知识层。

## Procedural Memory

Procedural memory 存储在这个 repo 中应该如何做事。

MVP 实现了存储和 reinforcement mechanism。每个 compacted session 都会写入或更新一个 pattern：

`Close sessions with a written outcome`

如果该 pattern 在 repo 中已经存在，它的 evidence count 会增加，confidence 会提升。这证明 procedural model 可以累积证据，虽然还没有实现丰富的 pattern extraction。

未来 procedural extraction 应该跨多个 episodes 推导 workflows，例如：

- 调试 auth bugs 时从哪里开始。
- 新增 route 时哪些文件必须一起修改。
- 某个模块最有用的测试命令是什么。
- 当前用户偏好怎样的 final answer。

## Wiki Materialization

Wiki pages 是 memory 的 generated views。

Repo import 会创建 `overview` page，包含 root path、stack summary 和 top-level files。

Session compaction 会创建或更新 `wiki` page，包含最新 decision、key files 和 recent semantic facts。

Wiki 被 materialized 到数据库，而不是每次从 raw memory 即时生成。这样之后更容易加入 source tracking、manual edits、verification 和 diffing。

## Context Retrieval

Context retrieval 由 `mem::working::get-session-context` 实现。

Context block 包含：

- recent semantic facts
- recent episodes
- current session observation trail
- optional current query

这足以演示 cross-session continuity，但还不是 search。真正的 retrieval layer 应该加入 lexical search、vector search、graph reranking 和 source attribution。

## Trust Model

当前 MVP 在 semantic 和 procedural memory 上记录 confidence，但还没有强制 verification 或 supersession。

对一个长期运行的 memory system 来说，这些能力不是可选项。未来版本应该支持：

- verify fact
- supersede fact
- mark stale
- suppress from context
- delete with audit
- trace every wiki sentence to sources

如果缺少这些控制，memory quality 会随着 repo 变化逐渐退化。
