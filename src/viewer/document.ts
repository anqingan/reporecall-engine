import type { DashboardSnapshot, RepoOverview, TimelineEvent, WikiPageRecord } from "../shared/types.ts";
import { escapeHtml } from "../shared/utils.ts";

function renderRepoCards(snapshot: DashboardSnapshot): string {
  if (!snapshot.repos.length) {
    return `<p class="muted">No repositories imported yet. Use the form below to add one.</p>`;
  }
  return snapshot.repos
    .map(
      (repo) => `
      <article class="card">
        <h3>${escapeHtml(repo.name)}</h3>
        <p>${escapeHtml(repo.stackSummary)}</p>
        <ul>
          <li>${repo.sessionCount} sessions</li>
          <li>${repo.episodeCount} episodes</li>
          <li>${repo.semanticCount} semantic facts</li>
          <li>${repo.proceduralCount} procedures</li>
        </ul>
        <button data-repo="${escapeHtml(repo.id)}" class="load-overview">Open overview</button>
      </article>
    `,
    )
    .join("");
}

function renderOverview(overview: RepoOverview | null): string {
  if (!overview) {
    return `<p class="muted">Select a repository to inspect its memory graph.</p>`;
  }
  return `
    <section class="panel">
      <h2>${escapeHtml(overview.repo.name)}</h2>
      <p>${escapeHtml(overview.repo.stackSummary)}</p>
      <p class="muted">${escapeHtml(overview.repo.rootPath)}</p>
      <h3>Top files</h3>
      <ul>${overview.topFiles.map((item) => `<li>${escapeHtml(item.path)} (${item.hits})</li>`).join("") || "<li>None yet</li>"}</ul>
      <h3>Semantic facts</h3>
      <ul>${overview.semanticFacts.map((item) => `<li><strong>${escapeHtml(item.title)}</strong>: ${escapeHtml(item.content)}</li>`).join("") || "<li>None yet</li>"}</ul>
      <h3>Procedural patterns</h3>
      <ul>${overview.proceduralPatterns.map((item) => `<li><strong>${escapeHtml(item.patternName)}</strong>: ${escapeHtml(item.recommendedSteps.join(" -> "))}</li>`).join("") || "<li>None yet</li>"}</ul>
    </section>
  `;
}

function renderTimeline(events: TimelineEvent[]): string {
  return `
    <section class="panel">
      <h2>Memory Timeline</h2>
      <ul class="timeline">
        ${
          events
            .map(
              (event) => `
              <li>
                <strong>${escapeHtml(event.title)}</strong>
                <span>${escapeHtml(event.kind)}</span>
                <time>${escapeHtml(event.createdAt)}</time>
              </li>
            `,
            )
            .join("") || "<li>No timeline yet.</li>"
        }
      </ul>
    </section>
  `;
}

function renderWiki(pages: WikiPageRecord[]): string {
  return `
    <section class="panel">
      <h2>Project Wiki</h2>
      ${pages.map((page) => `<article class="wiki"><h3>${escapeHtml(page.title)}</h3><pre>${escapeHtml(page.content)}</pre></article>`).join("") || "<p class=\"muted\">No wiki pages yet.</p>"}
    </section>
  `;
}

export function renderDashboardPage(
  snapshot: DashboardSnapshot,
  overview: RepoOverview | null,
  timeline: TimelineEvent[],
  wikiPages: WikiPageRecord[],
): string {
  return `<!doctype html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>RepoRecall Engine</title>
      <style>
        :root { color-scheme: light; --bg: #f3efe6; --panel: #fffdf8; --ink: #14213d; --accent: #d45d00; --muted: #6b7280; }
        body { margin: 0; font-family: Georgia, "Times New Roman", serif; background: radial-gradient(circle at top right, #ffe6d0, transparent 30%), var(--bg); color: var(--ink); }
        main { max-width: 1200px; margin: 0 auto; padding: 32px 20px 60px; }
        h1, h2, h3 { margin: 0 0 12px; }
        p, li, pre, button, input { font-size: 16px; }
        .hero { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 20px; align-items: start; margin-bottom: 28px; }
        .panel, .card, .composer { background: var(--panel); border: 1px solid rgba(20,33,61,0.12); box-shadow: 0 16px 40px rgba(20,33,61,0.08); padding: 20px; }
        .repo-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
        .layout { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 20px; }
        .muted { color: var(--muted); }
        button { background: var(--accent); color: white; border: 0; padding: 10px 14px; cursor: pointer; }
        input { width: 100%; padding: 10px 12px; border: 1px solid rgba(20,33,61,0.18); margin-bottom: 10px; }
        ul { padding-left: 18px; }
        .timeline { list-style: none; padding: 0; }
        .timeline li { border-top: 1px solid rgba(20,33,61,0.08); padding: 10px 0; display: grid; gap: 4px; }
        pre { white-space: pre-wrap; background: #f8f4ec; padding: 12px; border: 1px solid rgba(20,33,61,0.08); }
        @media (max-width: 900px) { .hero, .layout { grid-template-columns: 1fr; } }
      </style>
    </head>
    <body>
      <main>
        <section class="hero">
          <div class="panel">
            <h1>RepoRecall Engine</h1>
            <p>Daemon + MCP + hooks + viewer for repo-scoped long-term memory.</p>
            <p class="muted">Working, episodic, semantic, and procedural memory share one local SQLite backend.</p>
          </div>
          <form class="composer" id="import-form">
            <h2>Import Repository</h2>
            <input name="rootPath" placeholder="/absolute/path/to/repo" />
            <input name="alias" placeholder="Optional alias" />
            <button type="submit">Import</button>
          </form>
        </section>
        <section class="panel">
          <h2>Workspace Dashboard</h2>
          <div class="repo-grid">${renderRepoCards(snapshot)}</div>
        </section>
        <section class="layout">
          ${renderOverview(overview)}
          <div>
            ${renderTimeline(timeline)}
            ${renderWiki(wikiPages)}
          </div>
        </section>
      </main>
      <script>
        async function postJson(url, payload) {
          const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
          if (!res.ok) throw new Error(await res.text());
          return res.json();
        }

        document.getElementById("import-form").addEventListener("submit", async (event) => {
          event.preventDefault();
          const fd = new FormData(event.target);
          const rootPath = String(fd.get("rootPath") || "").trim();
          const alias = String(fd.get("alias") || "").trim();
          if (!rootPath) return;
          await postJson("/api/repos/import", { rootPath, alias });
          location.reload();
        });

        document.querySelectorAll(".load-overview").forEach((button) => {
          button.addEventListener("click", () => {
            const repoId = button.getAttribute("data-repo");
            if (!repoId) return;
            location.href = "/?repoId=" + encodeURIComponent(repoId);
          });
        });
      </script>
    </body>
  </html>`;
}
