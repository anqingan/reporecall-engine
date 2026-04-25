import { Database } from "../state/db.ts";
import { type EpisodeRow, type WikiPageRow, wikiPageFromRow } from "../state/rows.ts";
import { requireNonEmptyString } from "../shared/errors.ts";
import type { TimelineEvent, WikiPageRecord } from "../shared/types.ts";
import { parseJson } from "../shared/utils.ts";

export function registerReplayFunctions(runtime: import("../runtime.ts").RuntimeRegistry, db: Database): void {
  runtime.registerFunction<{ repoId: string }, TimelineEvent[]>("mem::timeline::repo", ({ repoId }) => {
    repoId = requireNonEmptyString(repoId, "repoId");
    const events: TimelineEvent[] = [];
    const repos = db.all<{ name: string; created_at: string }>(
      "SELECT name, created_at FROM repos WHERE id = :repoId",
      { repoId },
    );
    for (const repo of repos) {
      events.push({
        id: `repo-${repoId}`,
        kind: "repo",
        title: `Imported ${repo.name}`,
        createdAt: repo.created_at,
      });
    }
    const observations = db.all<{ id: string; event_type: string; title: string; created_at: string }>(
      "SELECT id, event_type, title, created_at FROM observations WHERE repo_id = :repoId ORDER BY created_at DESC LIMIT 50",
      { repoId },
    );
    for (const item of observations) {
      events.push({
        id: item.id,
        kind: "observation",
        title: item.title,
        subtitle: item.event_type,
        createdAt: item.created_at,
      });
    }
    const episodes = db.all<{ id: string; task_title: string; created_at: string }>(
      "SELECT id, task_title, created_at FROM episodes WHERE repo_id = :repoId ORDER BY created_at DESC LIMIT 30",
      { repoId },
    );
    for (const item of episodes) {
      events.push({
        id: item.id,
        kind: "episodic",
        title: item.task_title,
        subtitle: "Session compacted into episode",
        createdAt: item.created_at,
      });
    }
    const semantic = db.all<{ id: string; title: string; last_verified_at: string }>(
      "SELECT id, title, last_verified_at FROM semantic_facts WHERE repo_id = :repoId ORDER BY last_verified_at DESC LIMIT 30",
      { repoId },
    );
    for (const item of semantic) {
      events.push({
        id: item.id,
        kind: "semantic",
        title: item.title,
        createdAt: item.last_verified_at,
      });
    }
    const procedural = db.all<{ id: string; pattern_name: string; created_at: string }>(
      "SELECT id, pattern_name, created_at FROM procedural_patterns WHERE repo_id = :repoId ORDER BY created_at DESC LIMIT 30",
      { repoId },
    );
    for (const item of procedural) {
      events.push({
        id: item.id,
        kind: "procedural",
        title: item.pattern_name,
        createdAt: item.created_at,
      });
    }
    return events.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });

  runtime.registerFunction<{ sessionId: string }, unknown>("mem::replay::session", ({ sessionId }) => {
    sessionId = requireNonEmptyString(sessionId, "sessionId");
    const session = db.get("SELECT * FROM sessions WHERE id = :sessionId", { sessionId });
    const observations = db.all<{
      id: string;
      event_type: string;
      title: string;
      content: string;
      metadata_json: string;
      created_at: string;
    }>(
      "SELECT id, event_type, title, content, metadata_json, created_at FROM observations WHERE session_id = :sessionId ORDER BY created_at ASC",
      { sessionId },
    );
    const episode = db.get<EpisodeRow>("SELECT * FROM episodes WHERE session_id = :sessionId", { sessionId });
    return {
      session,
      observations: observations.map((item) => ({
        ...item,
        metadata: parseJson(item.metadata_json, {}),
      })),
      episode: episode
        ? {
            ...episode,
            keyFiles: parseJson(episode.key_files_json, []),
            failedAttempts: parseJson(episode.failed_attempts_json, []),
          }
        : null,
    };
  });

  runtime.registerFunction<{ repoId: string; slug?: string }, WikiPageRecord[]>("mem::wiki::pages", ({ repoId, slug }) => {
    repoId = requireNonEmptyString(repoId, "repoId");
    const pages = slug
      ? db.all<WikiPageRow>("SELECT * FROM wiki_pages WHERE repo_id = :repoId AND slug = :slug ORDER BY updated_at DESC", { repoId, slug })
      : db.all<WikiPageRow>("SELECT * FROM wiki_pages WHERE repo_id = :repoId ORDER BY updated_at DESC", { repoId });
    return pages.map(wikiPageFromRow);
  });
}
