import type {
  EpisodeRecord,
  ProceduralPatternRecord,
  RepoRecord,
  SemanticFactRecord,
  SessionRecord,
  WikiPageRecord,
} from "../shared/types.ts";

export interface RepoRow {
  id: string;
  name: string;
  root_path: string;
  stack_summary: string;
  status: "ready" | "indexing";
  created_at: string;
  updated_at: string;
}

export interface SessionRow {
  id: string;
  repo_id: string;
  agent_name: string;
  started_at: string;
  ended_at: string | null;
  status: "active" | "completed";
  task_title: string | null;
}

export interface EpisodeRow {
  id: string;
  repo_id: string;
  session_id: string;
  task_title: string;
  summary: string;
  key_files_json: string;
  failed_attempts_json: string;
  final_outcome: string;
  created_at: string;
}

export interface SemanticFactRow {
  id: string;
  repo_id: string;
  fact_type: string;
  title: string;
  content: string;
  confidence: number;
  source_episode_ids_json: string;
  source_files_json: string;
  created_at: string;
  last_verified_at: string;
}

export interface ProceduralPatternRow {
  id: string;
  repo_id: string;
  pattern_name: string;
  trigger_condition: string;
  recommended_steps_json: string;
  confidence: number;
  evidence_count: number;
  created_at: string;
}

export interface WikiPageRow {
  id: string;
  repo_id: string;
  slug: string;
  title: string;
  content: string;
  source_ids_json: string;
  updated_at: string;
}

export function repoFromRow(row: RepoRow): RepoRecord {
  return {
    id: row.id,
    name: row.name,
    rootPath: row.root_path,
    stackSummary: row.stack_summary,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function sessionFromRow(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    repoId: row.repo_id,
    agentName: row.agent_name,
    startedAt: row.started_at,
    endedAt: row.ended_at ?? undefined,
    status: row.status,
    taskTitle: row.task_title ?? undefined,
  };
}

export function episodeFromRow(row: EpisodeRow): EpisodeRecord {
  return {
    id: row.id,
    repoId: row.repo_id,
    sessionId: row.session_id,
    taskTitle: row.task_title,
    summary: row.summary,
    keyFilesJson: row.key_files_json,
    failedAttemptsJson: row.failed_attempts_json,
    finalOutcome: row.final_outcome,
    createdAt: row.created_at,
  };
}

export function semanticFactFromRow(row: SemanticFactRow): SemanticFactRecord {
  return {
    id: row.id,
    repoId: row.repo_id,
    factType: row.fact_type,
    title: row.title,
    content: row.content,
    confidence: row.confidence,
    sourceEpisodeIdsJson: row.source_episode_ids_json,
    sourceFilesJson: row.source_files_json,
    createdAt: row.created_at,
    lastVerifiedAt: row.last_verified_at,
  };
}

export function proceduralPatternFromRow(row: ProceduralPatternRow): ProceduralPatternRecord {
  return {
    id: row.id,
    repoId: row.repo_id,
    patternName: row.pattern_name,
    triggerCondition: row.trigger_condition,
    recommendedStepsJson: row.recommended_steps_json,
    confidence: row.confidence,
    evidenceCount: row.evidence_count,
    createdAt: row.created_at,
  };
}

export function wikiPageFromRow(row: WikiPageRow): WikiPageRecord {
  return {
    id: row.id,
    repoId: row.repo_id,
    slug: row.slug,
    title: row.title,
    content: row.content,
    sourceIdsJson: row.source_ids_json,
    updatedAt: row.updated_at,
  };
}
