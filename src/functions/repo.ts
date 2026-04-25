import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { Database } from "../state/db.ts";
import { repoFromRow, type ProceduralPatternRow, type RepoRow, type SemanticFactRow } from "../state/rows.ts";
import { ClientError, requireNonEmptyString } from "../shared/errors.ts";
import type {
  DashboardSnapshot,
  ImportRepoInput,
  ProceduralPatternRecord,
  RepoOverview,
  RepoRecord,
  SemanticFactRecord,
} from "../shared/types.ts";
import { generateId, nowIso, parseJson, repoNameFromPath, summarizeStack, tokenize } from "../shared/utils.ts";

function listTopLevelFiles(rootPath: string): string[] {
  try {
    return readdirSync(rootPath).slice(0, 200);
  } catch {
    return [];
  }
}

function scanInterestingFiles(rootPath: string): Array<{ path: string; text: string }> {
  const out: Array<{ path: string; text: string }> = [];
  const queue = [rootPath];
  while (queue.length && out.length < 40) {
    const current = queue.shift()!;
    let names: string[] = [];
    try {
      names = readdirSync(current);
    } catch {
      continue;
    }
    for (const name of names) {
      if (name === "node_modules" || name === ".git" || name === "dist" || name === "build") {
        continue;
      }
      const absolute = join(current, name);
      let stats;
      try {
        stats = statSync(absolute);
      } catch {
        continue;
      }
      if (stats.isDirectory()) {
        if (out.length < 40) queue.push(absolute);
        continue;
      }
      if (!stats.isFile()) continue;
      if (!/\.(ts|tsx|js|jsx|py|md|json|yml|yaml|toml|rs|go)$/.test(name)) continue;
      let text = "";
      try {
        text = readFileSync(absolute, "utf8").slice(0, 4000);
      } catch {
        continue;
      }
      out.push({ path: relative(rootPath, absolute), text });
      if (out.length >= 40) break;
    }
  }
  return out;
}

function deriveSemanticFacts(repoId: string, fileNames: string[], scanned: Array<{ path: string; text: string }>): Array<SemanticFactRecord> {
  const now = nowIso();
  const facts: Array<SemanticFactRecord> = [];
  const stackSummary = summarizeStack(fileNames);
  facts.push({
    id: generateId("sem"),
    repoId,
    factType: "stack",
    title: "Detected stack",
    content: stackSummary,
    confidence: 0.8,
    sourceEpisodeIdsJson: "[]",
    sourceFilesJson: JSON.stringify(fileNames.slice(0, 12)),
    createdAt: now,
    lastVerifiedAt: now,
  });

  const authFile = scanned.find((item) => /auth|middleware|session/i.test(item.path));
  if (authFile) {
    facts.push({
      id: generateId("sem"),
      repoId,
      factType: "module",
      title: "Auth-related entrypoint",
      content: `${authFile.path} appears relevant to authentication or session logic`,
      confidence: 0.65,
      sourceEpisodeIdsJson: "[]",
      sourceFilesJson: JSON.stringify([authFile.path]),
      createdAt: now,
      lastVerifiedAt: now,
    });
  }

  const testFile = scanned.find((item) => /test|spec/i.test(item.path));
  if (testFile) {
    facts.push({
      id: generateId("sem"),
      repoId,
      factType: "testing",
      title: "Testing footprint",
      content: `${testFile.path} indicates an existing test surface in the repository`,
      confidence: 0.7,
      sourceEpisodeIdsJson: "[]",
      sourceFilesJson: JSON.stringify([testFile.path]),
      createdAt: now,
      lastVerifiedAt: now,
    });
  }
  return facts;
}

export function registerRepoFunctions(runtime: import("../runtime.ts").RuntimeRegistry, db: Database): void {
  runtime.registerFunction<ImportRepoInput, RepoRecord>("mem::repo::import", (input) => {
    const rootPath = requireNonEmptyString(input?.rootPath, "rootPath");
    if (!existsSync(rootPath) || !statSync(rootPath).isDirectory()) {
      throw new ClientError(`rootPath is not a readable directory: ${rootPath}`);
    }
    const existing = db.get<RepoRow>("SELECT * FROM repos WHERE root_path = :rootPath", { rootPath });

    const topLevelFiles = listTopLevelFiles(rootPath);
    const scanned = scanInterestingFiles(rootPath);
    const now = nowIso();
    const repoId = existing?.id ?? generateId("repo");
    const name = input.alias?.trim() || existing?.name || repoNameFromPath(rootPath);
    const stackSummary = summarizeStack(topLevelFiles);

    db.run(
      `
      INSERT INTO repos (id, name, root_path, stack_summary, status, created_at, updated_at)
      VALUES (:id, :name, :rootPath, :stackSummary, 'ready', :createdAt, :updatedAt)
      ON CONFLICT(root_path) DO UPDATE SET
        name = excluded.name,
        stack_summary = excluded.stack_summary,
        status = 'ready',
        updated_at = excluded.updated_at
      `,
      {
        id: repoId,
        name,
        rootPath,
        stackSummary,
        createdAt: existing?.created_at ?? now,
        updatedAt: now,
      },
    );

    db.run("DELETE FROM semantic_facts WHERE repo_id = :repoId AND source_episode_ids_json = '[]'", { repoId });
    for (const fact of deriveSemanticFacts(repoId, topLevelFiles, scanned)) {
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

    db.run(
      `
      INSERT INTO wiki_pages (id, repo_id, slug, title, content, source_ids_json, updated_at)
      VALUES (:id, :repoId, 'overview', 'Project Overview', :content, '[]', :updatedAt)
      ON CONFLICT(repo_id, slug) DO UPDATE SET
        title = excluded.title,
        content = excluded.content,
        updated_at = excluded.updated_at
      `,
      {
        id: generateId("wiki"),
        repoId,
        content: [
          `# ${name}`,
          ``,
          `- Root path: ${rootPath}`,
          `- Stack summary: ${stackSummary}`,
          `- Notable top-level files: ${topLevelFiles.slice(0, 12).join(", ") || "none detected"}`,
        ].join("\n"),
        updatedAt: now,
      },
    );

    return {
      id: repoId,
      name,
      rootPath,
      stackSummary,
      status: "ready",
      createdAt: existing?.created_at ?? now,
      updatedAt: now,
    };
  });

  runtime.registerFunction<void, DashboardSnapshot>("mem::dashboard::snapshot", () => {
    const repos = db.all<{
      id: string;
      name: string;
      stack_summary: string;
      updated_at: string;
      session_count: number;
      episode_count: number;
      semantic_count: number;
      procedural_count: number;
    }>(
      `
      SELECT
        r.id,
        r.name,
        r.stack_summary,
        r.updated_at,
        (SELECT COUNT(*) FROM sessions s WHERE s.repo_id = r.id) AS session_count,
        (SELECT COUNT(*) FROM episodes e WHERE e.repo_id = r.id) AS episode_count,
        (SELECT COUNT(*) FROM semantic_facts f WHERE f.repo_id = r.id) AS semantic_count,
        (SELECT COUNT(*) FROM procedural_patterns p WHERE p.repo_id = r.id) AS procedural_count
      FROM repos r
      ORDER BY r.updated_at DESC
      `,
    );

    return {
      repos: repos.map((repo) => ({
        id: repo.id,
        name: repo.name,
        stackSummary: repo.stack_summary,
        sessionCount: repo.session_count,
        episodeCount: repo.episode_count,
        semanticCount: repo.semantic_count,
        proceduralCount: repo.procedural_count,
        updatedAt: repo.updated_at,
      })),
    };
  });

  runtime.registerFunction<{ repoId: string }, RepoOverview>("mem::repo::overview", ({ repoId }) => {
    const repoRow = db.get<RepoRow>("SELECT * FROM repos WHERE id = :repoId", { repoId });
    if (!repoRow) {
      throw new ClientError(`Repo not found: ${repoId}`, 404);
    }

    const observationRows = db.all<{ title: string; content: string; metadata_json: string }>(
      "SELECT title, content, metadata_json FROM observations WHERE repo_id = :repoId ORDER BY created_at DESC LIMIT 300",
      { repoId },
    );

    const fileHits = new Map<string, number>();
    const conceptHits = new Map<string, number>();
    for (const row of observationRows) {
      const metadata = parseJson<Record<string, unknown>>(row.metadata_json, {});
      const files = Array.isArray(metadata.files) ? metadata.files : [];
      for (const file of files) {
        if (typeof file === "string" && file) {
          fileHits.set(file, (fileHits.get(file) ?? 0) + 1);
        }
      }
      for (const token of tokenize(`${row.title} ${row.content}`)) {
        conceptHits.set(token, (conceptHits.get(token) ?? 0) + 1);
      }
    }

    const semanticFacts = db.all<SemanticFactRow>(
      "SELECT * FROM semantic_facts WHERE repo_id = :repoId ORDER BY last_verified_at DESC LIMIT 12",
      { repoId },
    );
    const proceduralPatterns = db.all<ProceduralPatternRow>(
      "SELECT * FROM procedural_patterns WHERE repo_id = :repoId ORDER BY evidence_count DESC, confidence DESC LIMIT 12",
      { repoId },
    );
    const recentEpisodes = db.all<{
      id: string;
      task_title: string;
      final_outcome: string;
      created_at: string;
    }>(
      "SELECT id, task_title, final_outcome, created_at FROM episodes WHERE repo_id = :repoId ORDER BY created_at DESC LIMIT 8",
      { repoId },
    );

    return {
      repo: repoFromRow(repoRow),
      topFiles: Array.from(fileHits.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([path, hits]) => ({ path, hits })),
      frequentConcepts: Array.from(conceptHits.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([term, hits]) => ({ term, hits })),
      recentEpisodes: recentEpisodes.map((item) => ({
        id: item.id,
        taskTitle: item.task_title,
        finalOutcome: item.final_outcome,
        createdAt: item.created_at,
      })),
      semanticFacts: semanticFacts.map((item) => ({
        id: item.id,
        title: item.title,
        content: item.content,
        confidence: item.confidence,
      })),
      proceduralPatterns: proceduralPatterns.map((item) => ({
        id: item.id,
        patternName: item.pattern_name,
        triggerCondition: item.trigger_condition,
        recommendedSteps: parseJson<string[]>(item.recommended_steps_json, []),
      })),
    };
  });
}
