import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "../src/state/db.ts";
import { RuntimeRegistry } from "../src/runtime.ts";
import { registerRepoFunctions } from "../src/functions/repo.ts";
import { registerMemoryFunctions } from "../src/functions/memory.ts";
import { registerReplayFunctions } from "../src/functions/replay.ts";
import type { EpisodeRecord, RepoOverview, RepoRecord, SessionRecord, WikiPageRecord } from "../src/shared/types.ts";

test("repo import and session compaction create overview artifacts", () => {
  const base = mkdtempSync(join(tmpdir(), "reporecall-"));
  const repoDir = join(base, "demo-repo");
  mkdirSync(repoDir);
  mkdirSync(join(repoDir, "src"));

  const db = new Database(join(base, "state.db"));
  const runtime = new RuntimeRegistry();
  registerRepoFunctions(runtime, db);
  registerMemoryFunctions(runtime, db);
  registerReplayFunctions(runtime, db);

  const repo = runtime.trigger<RepoRecord>("mem::repo::import", { rootPath: repoDir });
  assert.equal(repo.name, "demo-repo");

  const session = runtime.trigger<SessionRecord>("mem::session::start", {
    repoId: repo.id,
    agentName: "codex",
    taskTitle: "Trace auth bug",
  });
  runtime.trigger("mem::working::append-observation", {
    repoId: repo.id,
    sessionId: session.id,
    eventType: "post_tool_use",
    title: "Read auth middleware",
    content: "Investigated src/auth.ts and found token validation mismatch",
    metadata: { files: ["src/auth.ts"] },
  });
  const episode = runtime.trigger<EpisodeRecord>("mem::episodic::compact-session", {
    repoId: repo.id,
    sessionId: session.id,
    finalOutcome: "Use a single token validation path for both middleware and tests",
  });
  assert.equal(episode.taskTitle, "Trace auth bug");

  const overview = runtime.trigger<RepoOverview>("mem::repo::overview", { repoId: repo.id });
  assert.ok(overview.semanticFacts.length >= 1);

  const wiki = runtime.trigger<WikiPageRecord[]>("mem::wiki::pages", { repoId: repo.id, slug: "wiki" });
  assert.equal(wiki.length, 1);
});

test("repo-scoped session operations reject unknown repos and sessions", () => {
  const base = mkdtempSync(join(tmpdir(), "reporecall-"));
  const db = new Database(join(base, "state.db"));
  const runtime = new RuntimeRegistry();
  registerRepoFunctions(runtime, db);
  registerMemoryFunctions(runtime, db);
  registerReplayFunctions(runtime, db);

  assert.throws(
    () => runtime.trigger("mem::session::start", { repoId: "missing", agentName: "codex" }),
    /Repo not found/,
  );

  assert.throws(
    () =>
      runtime.trigger("mem::working::append-observation", {
        repoId: "missing",
        sessionId: "missing",
        eventType: "post_tool_use",
        title: "read",
        content: "",
      }),
    /Session not found/,
  );
});
