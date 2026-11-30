// backfill-agents.ts — Adds counts for selected agents to existing daily CSVs.
//
// When a new agent (or a new signature for a known agent) is added to commit-agents.ts or
// pr-agents.ts, the daily fetch only records it from that day on. This script fills in the
// past: for each date in the range it queries only the given agent keys and inserts or
// replaces their rows in the existing CSV. The day's total and all other rows stay as they
// were, so earlier numbers do not shift.
//
// To save search requests it first counts each agent per calendar month; a month with zero
// matches gets zero rows without daily queries (useful for signatures that only appeared
// recently).
//
// Usage:
//   bun run src/backfill-agents.ts commits codex_cli,qwen 2025-01-01 2026-11-29
//   bun run src/backfill-agents.ts prs copilot 2026-11-01 2026-11-29

import { Octokit } from "octokit";
import { throttling } from "@octokit/plugin-throttling";
import { retry } from "@octokit/plugin-retry";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { AGENTS } from "./commit-agents.js";
import { PR_AGENTS } from "./pr-agents.js";
import { findMissingLogins, looksUnfiltered, warn } from "./query-guard.js";

const OctokitWithPlugins = Octokit.plugin(throttling, retry);
const octokit = new OctokitWithPlugins({
  auth: process.env.GITHUB_TOKEN,
  retry: { doNotRetry: [404, 422] },
  throttle: {
    onRateLimit: (retryAfter: number, options: any, o: any, retryCount: number) => {
      o.log.warn(`Rate limit hit for ${options.url}, retrying after ${retryAfter}s`);
      return retryCount < 5;
    },
    onSecondaryRateLimit: (retryAfter: number, options: any, o: any, retryCount: number) => {
      o.log.warn(`Secondary rate limit hit for ${options.url}, retrying after ${retryAfter}s`);
      return retryCount < 5;
    },
  },
});

type Kind = "commits" | "prs";

// The same query shapes as fetch-commits.ts and fetch-prs.ts, so backfilled and daily
// numbers are comparable.
function buildQuery(kind: Kind, agentQuery: string, range: string): string {
  return kind === "commits"
    ? `is:public ${agentQuery} committer-date:${range}`
    : `is:pr ${agentQuery} created:${range}`;
}

async function count(kind: Kind, q: string): Promise<number> {
  const resp =
    kind === "commits"
      ? await octokit.rest.search.commits({ q, per_page: 1 })
      : await octokit.rest.search.issuesAndPullRequests({ q, per_page: 1 });
  return resp.data.total_count;
}

function datesBetween(start: string, end: string): string[] {
  const out: string[] = [];
  const cur = new Date(start + "T00:00:00Z");
  const last = new Date(end + "T00:00:00Z");
  while (cur <= last) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

// Insert or replace one agent row in a daily CSV, keeping the other rows' order.
function upsertRow(file: string, date: string, key: string, value: number): void {
  const lines = readFileSync(file, "utf-8").trim().split(/\r?\n/);
  const row = `${date},${key},${value}`;
  const idx = lines.findIndex((l) => l.split(",")[1] === key);
  if (idx >= 0) lines[idx] = row;
  else lines.push(row);
  writeFileSync(file, lines.join("\n") + "\n");
}

function readTotal(file: string): number {
  const line = readFileSync(file, "utf-8")
    .split(/\r?\n/)
    .find((l) => l.split(",")[1] === "total");
  return line ? parseInt(line.split(",")[2], 10) : 0;
}

async function main() {
  const [kindArg, keysArg, start, endArg] = process.argv.slice(2);
  if ((kindArg !== "commits" && kindArg !== "prs") || !keysArg || !start) {
    console.error("Usage: bun run src/backfill-agents.ts commits|prs KEY[,KEY...] START [END]");
    process.exit(1);
  }
  const kind = kindArg as Kind;
  const dir = kind === "commits" ? "commit-data-raw" : "pr-data";
  const defs = kind === "commits" ? AGENTS : PR_AGENTS;
  const agents = keysArg.split(",").map((k) => {
    const a = defs.find((d) => d.key === k.trim());
    if (!a) throw new Error(`Unknown ${kind} agent key: ${k}`);
    return a;
  });

  const missing = await findMissingLogins(
    octokit,
    agents.map((a) => a.query),
  );
  if (missing.size > 0) {
    throw new Error(`These author logins do not exist: ${[...missing].join(", ")}`);
  }

  // Only dates that already have a data file; the daily fetch owns creating files.
  const dates = datesBetween(start, endArg ?? start).filter((d) =>
    existsSync(join(dir, `${d}.csv`)),
  );
  console.log(`Backfilling ${agents.map((a) => a.key).join(", ")} for ${dates.length} day(s)`);

  // Group dates by month for the zero-month shortcut.
  const months = new Map<string, string[]>();
  for (const d of dates) {
    const m = d.slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), d]);
  }

  for (const agent of agents) {
    for (const [month, days] of months) {
      const range = `${days[0]}..${days[days.length - 1]}`;
      const monthly = await count(kind, buildQuery(kind, agent.query, range));
      if (monthly === 0) {
        for (const d of days) upsertRow(join(dir, `${d}.csv`), d, agent.key, 0);
        console.log(`${agent.key} ${month}: 0 (whole month)`);
        continue;
      }
      for (const d of days) {
        const file = join(dir, `${d}.csv`);
        const c = await count(kind, buildQuery(kind, agent.query, d));
        if (looksUnfiltered(c, readTotal(file))) {
          warn(`${d}: ${agent.key}=${c} is over half of the day's total; not written`);
          continue;
        }
        upsertRow(file, d, agent.key, c);
      }
      console.log(`${agent.key} ${month}: done (month total ${monthly})`);
    }
  }
}

main();
