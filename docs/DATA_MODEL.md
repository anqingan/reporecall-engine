# 数据模型

RepoRecall Engine 使用 file-based SQLite 存储数据。MVP 阶段的 schema 刻意保持较小，但已经能对应产品计划中的四层 memory。

## repos

`repos` 表保存已导入的仓库。

重要字段：

- `id`：稳定 repo ID，其他所有表都通过它关联仓库。
- `name`：展示名称，通常来自文件夹名，也可以由 alias 指定。
- `root_path`：本地文件系统路径。
- `stack_summary`：轻量检测出的技术栈摘要。
- `status`：当前为 `ready` 或 `indexing`。
- `created_at` 和 `updated_at`：生命周期时间戳。

repo row 是隔离边界的根。sessions、observations、episodes、facts、procedures、wiki pages 都引用 `repo_id`。

## sessions

`sessions` 表保存一次 agent 工作会话。

重要字段：

- `id`：session ID。
- `repo_id`：本次工作所属仓库。
- `agent_name`：来源 agent，例如 Codex 或 Claude Code。
- `started_at` 和 `ended_at`：session 生命周期时间戳。
- `status`：`active` 或 `completed`。
- `task_title`：可选的人类可读任务标签。

Sessions 用来归组 observations。一个 completed session 可以被压缩成 episode。

## observations

`observations` 表是当前 Working Memory 的实现。

重要字段：

- `id`：observation ID。
- `repo_id`：仓库作用域。
- `session_id`：所属 session。
- `event_type`：事件类别，例如 `post_tool_use`。
- `title`：短事件标签。
- `content`：事件正文或 tool output summary。
- `metadata_json`：JSON metadata。当前实现会读取其中的 `files`。
- `created_at`：事件时间戳。

Observations 故意保留比较原始的形态。它们先记录发生了什么，然后系统再决定哪些内容应该变成长久记忆。

## episodes

`episodes` 表是 Episodic Memory 的实现。

重要字段：

- `id`：episode ID。
- `repo_id`：仓库作用域。
- `session_id`：来源 session。
- `task_title`：任务标签。
- `summary`：session 的压缩描述。
- `key_files_json`：重要文件 JSON array。
- `failed_attempts_json`：失败尝试 JSON array。
- `final_outcome`：最终结果。
- `created_at`：压缩时间。

Episodes 由 `mem::episodic::compact-session` 创建。它们是 raw working memory 和 durable project knowledge 之间的桥。

## semantic_facts

`semantic_facts` 表是 Semantic Memory 的实现。

重要字段：

- `id`：semantic fact ID。
- `repo_id`：仓库作用域。
- `fact_type`：类别，例如 `stack`、`module`、`testing` 或 `decision`。
- `title`：短事实标签。
- `content`：事实正文。
- `confidence`：置信度。
- `source_episode_ids_json`：来源 episodes，如果有。
- `source_files_json`：来源 files，如果有。
- `created_at` 和 `last_verified_at`：生命周期时间戳。

Semantic facts 旨在表示仓库中的稳定知识。当前 MVP 从 repo import heuristics 和 session outcomes 中创建它们。

## procedural_patterns

`procedural_patterns` 表是 Procedural Memory 的实现。

重要字段：

- `id`：pattern ID。
- `repo_id`：仓库作用域。
- `pattern_name`：procedure 名称。
- `trigger_condition`：procedure 适用时机。
- `recommended_steps_json`：推荐步骤 JSON array。
- `confidence`：置信度。
- `evidence_count`：该 pattern 被强化的次数。
- `created_at`：创建时间戳。

当前 MVP 会在 session compaction 期间强化一个 closeout pattern。后续版本应该从重复 episodes 中推导 repo-specific procedures。

## wiki_pages

`wiki_pages` 表保存生成的 project wiki pages。

重要字段：

- `id`：wiki page ID。
- `repo_id`：仓库作用域。
- `slug`：页面 slug，例如 `overview` 或 `wiki`。
- `title`：页面标题。
- `content`：类似 markdown 的页面内容。
- `source_ids_json`：source IDs JSON array。
- `updated_at`：materialization 时间戳。

Wiki pages 是面向产品展示的 artifacts。它们把 memory 转成用户可以检查的知识资产。

## Row Mapping

SQLite columns 使用 snake_case。Application types 使用 camelCase。`src/state/rows.ts` 负责显式维护这种转换。

这很重要，因为如果 raw SQL rows 泄漏到 viewer 或 MCP layer，API 会更难稳定。任何新表都应该有对应的 row interface 和 conversion function。

## JSON Fields

若干字段存储 JSON strings：

- `metadata_json`
- `key_files_json`
- `failed_attempts_json`
- `source_episode_ids_json`
- `source_files_json`
- `recommended_steps_json`
- `source_ids_json`

这对 MVP 是可以接受的，因为数据量小，并且大多数时候都是整条记录读取。如果未来需要频繁查询这些 arrays 内部的内容，就应该把它们规范化成 join tables。
