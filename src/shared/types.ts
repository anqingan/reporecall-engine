export type MemoryTier = "working" | "episodic" | "semantic" | "procedural";

export interface RepoRecord {
  id: string;
  name: string;
  rootPath: string;
  stackSummary: string;
  status: "ready" | "indexing";
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  id: string;
  repoId: string;
  agentName: string;
  startedAt: string;
  endedAt?: string;
  status: "active" | "completed";
  taskTitle?: string;
}

export interface ObservationRecord {
  id: string;
  repoId: string;
  sessionId: string;
  eventType: string;
  title: string;
  content: string;
  metadataJson: string;
  createdAt: string;
}

export interface EpisodeRecord {
  id: string;
  repoId: string;
  sessionId: string;
  taskTitle: string;
  summary: string;
  keyFilesJson: string;
  failedAttemptsJson: string;
  finalOutcome: string;
  createdAt: string;
}

export interface SemanticFactRecord {
  id: string;
  repoId: string;
  factType: string;
  title: string;
  content: string;
  confidence: number;
  sourceEpisodeIdsJson: string;
  sourceFilesJson: string;
  createdAt: string;
  lastVerifiedAt: string;
}

export interface ProceduralPatternRecord {
  id: string;
  repoId: string;
  patternName: string;
  triggerCondition: string;
  recommendedStepsJson: string;
  confidence: number;
  evidenceCount: number;
  createdAt: string;
}

export interface WikiPageRecord {
  id: string;
  repoId: string;
  slug: string;
  title: string;
  content: string;
  sourceIdsJson: string;
  updatedAt: string;
}

export interface RepoOverview {
  repo: RepoRecord;
  topFiles: Array<{ path: string; hits: number }>;
  frequentConcepts: Array<{ term: string; hits: number }>;
  recentEpisodes: Array<{
    id: string;
    taskTitle: string;
    finalOutcome: string;
    createdAt: string;
  }>;
  semanticFacts: Array<{
    id: string;
    title: string;
    content: string;
    confidence: number;
  }>;
  proceduralPatterns: Array<{
    id: string;
    patternName: string;
    triggerCondition: string;
    recommendedSteps: string[];
  }>;
}

export interface TimelineEvent {
  id: string;
  kind: MemoryTier | "observation" | "repo";
  title: string;
  subtitle?: string;
  createdAt: string;
}

export interface DashboardSnapshot {
  repos: Array<{
    id: string;
    name: string;
    stackSummary: string;
    sessionCount: number;
    episodeCount: number;
    semanticCount: number;
    proceduralCount: number;
    updatedAt: string;
  }>;
}

export interface ImportRepoInput {
  rootPath: string;
  alias?: string;
}

export interface StartSessionInput {
  repoId: string;
  agentName: string;
  taskTitle?: string;
}

export interface ObserveInput {
  repoId: string;
  sessionId: string;
  eventType: string;
  title: string;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface EndSessionInput {
  repoId: string;
  sessionId: string;
  finalOutcome?: string;
}

export interface ContextRequest {
  repoId: string;
  sessionId: string;
  query?: string;
}

export interface ToolCallRequest {
  name: string;
  arguments?: Record<string, unknown>;
}
