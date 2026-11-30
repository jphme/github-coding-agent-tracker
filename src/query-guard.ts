// query-guard.ts — Protects agent counts against search queries that silently match everything.
//
// GitHub's search API does not reject an `author:` qualifier whose login does not exist. It
// drops the qualifier and returns the count for the rest of the query, i.e. every public
// commit (or PR) of that day. This happened when the jetbrains-junie[bot] account disappeared:
// from 2026-07-27 the "Junie" count equalled the total, and the commit share chart showed
// other agents far above 100%.
//
// Two checks guard against this:
//   1. Before fetching, every `author:` login is looked up via the users API. Agents whose
//      login does not resolve are skipped.
//   2. After fetching, an agent count above MAX_AGENT_SHARE of the day's total is treated as
//      an unfiltered query and dropped. No agent comes close to half of all public activity.

import type { Octokit } from "octokit";

export const MAX_AGENT_SHARE = 0.5;

// Extract the logins used in `author:` qualifiers, e.g. "author:copilot-swe-agent[bot]".
function authorLogins(query: string): string[] {
  return [...query.matchAll(/(?:^|\s)author:(\S+)/g)].map((m) => m[1]);
}

// Return the set of `author:` logins (across all queries) that do not exist on GitHub.
// A lookup that fails for another reason (network, rate limit) counts as existing, so a
// transient error never removes an agent; the share check below still applies.
export async function findMissingLogins(octokit: Octokit, queries: string[]): Promise<Set<string>> {
  const logins = new Set(queries.flatMap(authorLogins));
  const missing = new Set<string>();
  for (const login of logins) {
    try {
      await octokit.request("GET /users/{username}", { username: login });
    } catch (err: any) {
      if (err?.status === 404) missing.add(login);
    }
  }
  return missing;
}

export function usesMissingLogin(query: string, missing: Set<string>): boolean {
  return authorLogins(query).some((l) => missing.has(l));
}

export function looksUnfiltered(count: number, total: number): boolean {
  return total > 0 && count > total * MAX_AGENT_SHARE;
}

// Emit a warning that shows up as an annotation in GitHub Actions and as plain text locally.
export function warn(message: string): void {
  console.warn(process.env.GITHUB_ACTIONS ? `::warning::${message}` : `Warning: ${message}`);
}
