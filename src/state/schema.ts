export const schemaStatements = [
  `
  CREATE TABLE IF NOT EXISTS repos (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    root_path TEXT NOT NULL UNIQUE,
    stack_summary TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
  `,
  `
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    repo_id TEXT NOT NULL,
    agent_name TEXT NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    status TEXT NOT NULL,
    task_title TEXT,
    FOREIGN KEY (repo_id) REFERENCES repos(id)
  )
  `,
  `
  CREATE TABLE IF NOT EXISTS observations (
    id TEXT PRIMARY KEY,
    repo_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    metadata_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (repo_id) REFERENCES repos(id),
    FOREIGN KEY (session_id) REFERENCES sessions(id)
  )
  `,
  `
  CREATE TABLE IF NOT EXISTS episodes (
    id TEXT PRIMARY KEY,
    repo_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    task_title TEXT NOT NULL,
    summary TEXT NOT NULL,
    key_files_json TEXT NOT NULL,
    failed_attempts_json TEXT NOT NULL,
    final_outcome TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (repo_id) REFERENCES repos(id),
    FOREIGN KEY (session_id) REFERENCES sessions(id)
  )
  `,
  `
  CREATE TABLE IF NOT EXISTS semantic_facts (
    id TEXT PRIMARY KEY,
    repo_id TEXT NOT NULL,
    fact_type TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    confidence REAL NOT NULL,
    source_episode_ids_json TEXT NOT NULL,
    source_files_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_verified_at TEXT NOT NULL,
    FOREIGN KEY (repo_id) REFERENCES repos(id)
  )
  `,
  `
  CREATE TABLE IF NOT EXISTS procedural_patterns (
    id TEXT PRIMARY KEY,
    repo_id TEXT NOT NULL,
    pattern_name TEXT NOT NULL,
    trigger_condition TEXT NOT NULL,
    recommended_steps_json TEXT NOT NULL,
    confidence REAL NOT NULL,
    evidence_count INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (repo_id) REFERENCES repos(id)
  )
  `,
  `
  CREATE TABLE IF NOT EXISTS wiki_pages (
    id TEXT PRIMARY KEY,
    repo_id TEXT NOT NULL,
    slug TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    source_ids_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (repo_id, slug),
    FOREIGN KEY (repo_id) REFERENCES repos(id)
  )
  `
];
