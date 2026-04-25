import { Database } from "../state/db.ts";
import { type SemanticFactRow, type SessionRow } from "../state/rows.ts";
import { ClientError, requireNonEmptyString } from "../shared/errors.ts";
import type {
  ContextRequest,
  EndSessionInput,
  EpisodeRecord,
  ObserveInput,
  ProceduralPatternRecord,
  SemanticFactRecord,
  SessionRecord,
  StartSessionInput,
} from "../shared/types.ts";
import { generateId, nowIso, parseJson } from "../shared/utils.ts";

function extractFiles(metadata: Record<string, unknown> | undefined, content: string): string[] {
  const fromMetadata = Array.isArray(metadata?.files)
    ? metadata.files.filter((value): value is string => typeof value === "string")
    : [];
  const fromContent = content
    .split(/\s+/)
    .filter((part) => /[./][a-z0-9_-]+\.[a-z]+/i.test(part))
    .map((part) => part.replace(/[),.:;]+$/g, ""));
  return Array.from(new Set([...fromMetadata, ...fromContent])).slice(0, 12);
}

function maybeFailure(title: string, content: string): string | null {
  if (/fail|error|exception|timeout/i.test(`${title} ${content}`)) {
    return title || content.slice(0, 120);
  }
  return null;
}

function summarizeEpisode(observations: Array<{ event_type: string; title: string; content: string }>): string {
  const highlights = observations.slice(0, 5).map((item) => `${item.event_type}: ${item.title}`);
  return highlights.length
    ? `Session captured ${observations.length} observations. Highlights: ${highlights.join("; ")}`
    : "Session ended without stored observations.";
}

function upsertSemanticFact(db: Database, fact: SemanticFactRecord): void {
  db.run(
    `
    INSERT INTO semantic_facts (
      id, repo_id, fact_type, title, content, confidence, source_episode_ids_json,
      source_files_json, created_at, last_verified_at
    ) VALUES (
      :id, :repoId, :factType, :title, :content, :confidence, :sourceEpisodeIdsJson,
      :sourceFilesJson, :createdAt, :lastVerifiedAt
    )
    `,
    fact,
  );
}

function upsertProceduralPattern(db: Database, pattern: ProceduralPatternRecord): void {
  const existing = db.get<{ id: string; evidence_count: number }>(
    "SELECT id, evidence_count FROM procedural_patterns WHERE repo_id = :repoId AND pattern_name = :patternName",
    { repoId: pattern.repoId, patternName: pattern.patternName },
  );
  if (existing) {
    db.run(
      `
      UPDATE procedural_patterns
      SET evidence_count = :evidenceCount,
          confidence = :confidence,
          recommended_steps_json = :recommendedStepsJson
      WHERE id = :id
      `,
      {
        id: existing.id,
        evidenceCount: existing.evidence_count + pattern.evidenceCount,
        confidence: Math.max(pattern.confidence, 0.7),
        recommendedStepsJson: pattern.recommendedStepsJson,
      },
    );
    return;
  }
  db.run(
    `
    INSERT INTO procedural_patterns (
      id, repo_id, pattern_name, trigger_condition, recommended_steps_json, confidence, evidence_count, created_at
    ) VALUES (
      :id, :repoId, :patternName, :triggerCondition, :recommendedStepsJson, :confidence, :evidenceCount, :createdAt
    )
    `,
    pattern,
  );
}

export function registerMemoryFunctions(runtime: import("../runtime.ts").RuntimeRegistry, db: Database): void {
  runtime.registerFunction<StartSessionInput, SessionRecord>("mem::session::start", (input) => {
    const repoId = requireNonEmptyString(input?.repoId, "repoId");
    const agentName = requireNonEmptyString(input?.agentName, "agentName");
    const repo = db.get("SELECT id FROM repos WHERE id = :repoId", { repoId });
    if (!repo) {
      throw new ClientError(`Repo not found: ${repoId}`, 404);
    }
    const now = nowIso();
    const session: SessionRecord = {
      id: generateId("ses"),
      repoId,
      agentName,
      startedAt: now,
      status: "active",
      taskTitle: input.taskTitle?.trim() || undefined,
    };
    db.run(
      `
      INSERT INTO sessions (id, repo_id, agent_name, started_at, ended_at, status, task_title)
      VALUES (:id, :repoId, :agentName, :startedAt, NULL, :status, :taskTitle)
      `,
      session,
    );
    return session;
  });

  runtime.registerFunction<ObserveInput, { ok: true; observationId: string }>("mem::working::append-observation", (input) => {
    const repoId = requireNonEmptyString(input?.repoId, "repoId");
    const sessionId = requireNonEmptyString(input?.sessionId, "sessionId");
    const eventType = requireNonEmptyString(input?.eventType, "eventType");
    const title = requireNonEmptyString(input?.title, "title");
    const content = typeof input?.content === "string" ? input.content : "";
    const session = db.get<SessionRow>("SELECT * FROM sessions WHERE id = :sessionId AND repo_id = :repoId", { sessionId, repoId });
    if (!session) {
      throw new ClientError(`Session not found for repo: ${sessionId}`, 404);
    }
    const id = generateId("obs");
    db.run(
      `
      INSERT INTO observations (id, repo_id, session_id, event_type, title, content, metadata_json, created_at)
      VALUES (:id, :repoId, :sessionId, :eventType, :title, :content, :metadataJson, :createdAt)
      `,
      {
        id,
        repoId,
        sessionId,
        eventType,
        title,
        content,
        metadataJson: JSON.stringify(input.metadata ?? {}),
        createdAt: nowIso(),
      },
    );
    return { ok: true, observationId: id };
  });

  runtime.registerFunction<ContextRequest, { context: string }>("mem::working::get-session-context", (input) => {
    const repoId = requireNonEmptyString(input?.repoId, "repoId");
    const sessionId = requireNonEmptyString(input?.sessionId, "sessionId");
    const semantic = db.all<SemanticFactRow>(
      "SELECT * FROM semantic_facts WHERE repo_id = :repoId ORDER BY last_verified_at DESC LIMIT 6",
      { repoId },
    );
    const episodes = db.all<{ task_title: string; summary: string; final_outcome: string }>(
      "SELECT task_title, summary, final_outcome FROM episodes WHERE repo_id = :repoId ORDER BY created_at DESC LIMIT 3",
      { repoId },
    );
    const sessionObservations = db.all<{ event_type: string; title: string }>(
      "SELECT event_type, title FROM observations WHERE session_id = :sessionId ORDER BY created_at DESC LIMIT 5",
      { sessionId },
    );
    const sections = [
      `Repo facts: ${semantic.map((item) => `${item.title}: ${item.content}`).join(" | ") || "none yet"}`,
      `Recent episodes: ${episodes.map((item) => `${item.task_title} -> ${item.final_outcome || item.summary}`).join(" | ") || "none yet"}`,
      `Current session trail: ${sessionObservations.map((item) => `[${item.event_type}] ${item.title}`).join(" | ") || "no observations yet"}`,
    ];
    if (input.query?.trim()) {
      sections.push(`Current query: ${input.query.trim()}`);
    }
    return { context: sections.join("\n") };
  });

  runtime.registerFunction<EndSessionInput, EpisodeRecord>("mem::episodic::compact-session", (input) => {
    const repoId = requireNonEmptyString(input?.repoId, "repoId");
    const sessionId = requireNonEmptyString(input?.sessionId, "sessionId");
    const session = db.get<SessionRow>("SELECT * FROM sessions WHERE id = :sessionId AND repo_id = :repoId", { sessionId, repoId });
    if (!session) {
      throw new ClientError(`Session not found for repo: ${sessionId}`, 404);
    }
    const observations = db.all<{
      event_type: string;
      title: string;
      content: string;
      metadata_json: string;
    }>("SELECT event_type, title, content, metadata_json FROM observations WHERE session_id = :sessionId ORDER BY created_at ASC", {
      sessionId,
    });
    const keyFiles = new Set<string>();
    const failedAttempts = new Set<string>();
    for (const row of observations) {
      const metadata = parseJson<Record<string, unknown>>(row.metadata_json, {});
      for (const file of extractFiles(metadata, row.content)) {
        keyFiles.add(file);
      }
      const failure = maybeFailure(row.title, row.content);
      if (failure) failedAttempts.add(failure);
    }
    const now = nowIso();
    const episode: EpisodeRecord = {
      id: generateId("epi"),
      repoId,
      sessionId,
      taskTitle: session.task_title || `Session handled by ${session.agent_name}`,
      summary: summarizeEpisode(observations),
      keyFilesJson: JSON.stringify(Array.from(keyFiles)),
      failedAttemptsJson: JSON.stringify(Array.from(failedAttempts)),
      finalOutcome: input.finalOutcome?.trim() || "Session completed without explicit final outcome",
      createdAt: now,
    };
    db.run(
      `
      INSERT INTO episodes (id, repo_id, session_id, task_title, summary, key_files_json, failed_attempts_json, final_outcome, created_at)
      VALUES (:id, :repoId, :sessionId, :taskTitle, :summary, :keyFilesJson, :failedAttemptsJson, :finalOutcome, :createdAt)
      `,
      episode,
    );
    db.run(
      "UPDATE sessions SET status = 'completed', ended_at = :endedAt WHERE id = :sessionId",
      { endedAt: now, sessionId },
    );

    const semanticFact: SemanticFactRecord = {
      id: generateId("sem"),
      repoId,
      factType: "decision",
      title: `Decision from ${episode.taskTitle}`,
      content: episode.finalOutcome,
      confidence: 0.72,
      sourceEpisodeIdsJson: JSON.stringify([episode.id]),
      sourceFilesJson: episode.keyFilesJson,
      createdAt: now,
      lastVerifiedAt: now,
    };
    upsertSemanticFact(db, semanticFact);

    const proceduralPattern: ProceduralPatternRecord = {
      id: generateId("proc"),
      repoId,
      patternName: "Close sessions with a written outcome",
      triggerCondition: "session_end",
      recommendedStepsJson: JSON.stringify([
        "Review session observations",
        "List the files that mattered",
        "Capture failed attempts separately",
        "Persist a concise final outcome",
      ]),
      confidence: 0.6,
      evidenceCount: 1,
      createdAt: now,
    };
    upsertProceduralPattern(db, proceduralPattern);

    const wikiContent = [
      `# Project Wiki`,
      ``,
      `## Recent decision`,
      `- Task: ${episode.taskTitle}`,
      `- Outcome: ${episode.finalOutcome}`,
      `- Key files: ${parseJson<string[]>(episode.keyFilesJson, []).join(", ") || "none"}`,
      ``,
      `## Semantic memory`,
      ...db
        .all<SemanticFactRecord>("SELECT * FROM semantic_facts WHERE repo_id = :repoId ORDER BY last_verified_at DESC LIMIT 8", {
          repoId,
        })
        .map((item) => `- ${item.title}: ${item.content}`),
    ].join("\n");

    db.run(
      `
      INSERT INTO wiki_pages (id, repo_id, slug, title, content, source_ids_json, updated_at)
      VALUES (:id, :repoId, 'wiki', 'Project Wiki', :content, :sourceIdsJson, :updatedAt)
      ON CONFLICT(repo_id, slug) DO UPDATE SET
        title = excluded.title,
        content = excluded.content,
        source_ids_json = excluded.source_ids_json,
        updated_at = excluded.updated_at
      `,
      {
        id: generateId("wiki"),
        repoId,
        content: wikiContent,
        sourceIdsJson: JSON.stringify([episode.id, semanticFact.id]),
        updatedAt: now,
      },
    );
    return episode;
  });
}
