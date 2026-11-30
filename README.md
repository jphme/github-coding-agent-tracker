# GitHub Coding Agent Monitor

A public, auditable log of AI coding agent commit and PR counts on public GitHub repos over time.
The following charts and table are updated automatically by GitHub Actions running on a daily schedule.

## Commit Share

![AI Agent Commits as Share of All Public GitHub Commits](commit-share-chart.png)

## PR Share

![AI Agent PRs as Share of All Public GitHub Pull Requests](pr-share-chart.png)

## Claude Code: Commits vs PRs

![Claude Code Commit vs PR Share](claude-dual-chart.png)

## Total GitHub Activity

![Total Public GitHub Activity](total-activity-chart.png)

<!-- recent-table-start -->

10-day rolling average, as a % of all public commits on GitHub of the top 3 coding agents (by detected commit count).

| Agent        |                      | %      |
| ------------ | -------------------- | ------ |
| Claude Code  | ████████████████████ | 24.14% |
| Cursor       |                      | 0.53%  |
| OpenAI Codex |                      | 0.12%  |

<!-- recent-table-end -->

## Caveats

Given the methodology described below, there are some implicit limits to this data:

1. Only public GitHub activity is monitored, private repos are not accessible by the queries used.
2. Only commits where a coding agent has left a "signature" can be detected (e.g. `Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>`). Several popular agents leave none by default, among them Gemini CLI, Cline, Roo Code, Kilo Code, Kiro, Augment and Goose.
3. Only commits on default branches are indexed by GitHub's search.

Some coding agents may be more prevalent in private repos vs public repos. Some may not show up much in this data because they don't leave a "signature."
As such, be wary of what you conclude from this data.

In general, the data is meant to highlight broad trends around coding agent adoption overall.

We'd welcome more companies and developers to leave signatures in their commits so we can track this for the community. Additionally, we'd welcome any contributions to this repo to improve how data is collected, additional analysis, or other improvements.

## How It Works

A daily GitHub Action uses the [GitHub Search API](https://docs.github.com/en/rest/search/search#search-commits) to count new public commits matching each coding agent's signature. Total public commits are counted in 24x 1-hour windows and summed.

Results are stored as flat CSVs in `commit-data-raw/YYYY-MM-DD.csv` (raw) and `commit-data/YYYY-MM-DD.csv` (corrected for outliers), and committed back to this repo, along with updated charts.

Specific coding agents are detected using the following search queries:

| Agent                | Search Query                                      | Since       |
| -------------------- | ------------------------------------------------- | ----------- |
| Claude Code          | `noreply@anthropic.com`                           |             |
| GitHub Copilot       | `author:copilot-swe-agent[bot]`                   |             |
| GitHub Copilot       | `"198982749+Copilot@users.noreply.github.com"`    | backfill    |
| Devin AI             | `author:devin-ai-integration[bot]`                |             |
| Aider                | `aider.chat`                                      |             |
| OpenAI Codex (cloud) | `author:chatgpt-codex-connector[bot]`             |             |
| OpenAI Codex (CLI)   | `"noreply@openai.com"`                            | backfill    |
| OpenCode             | `noreply@opencode.ai`                             |             |
| Cursor (Editor)      | `cursoragent@cursor.com`                          |             |
| Cursor (Background)  | `author-email:cursoragent@cursor.com`             |             |
| Google Jules         | `author:google-labs-jules[bot]`                   |             |
| Google Antigravity   | `"Antigravity" "noreply@google.com"`              | backfill    |
| Amazon Q             | `author:amazon-q-developer[bot]`                  |             |
| Amp (Sourcegraph)    | `amp@ampcode.com`                                 |             |
| Windsurf             | `windsurf@codeium.com`                            |             |
| Qwen Code            | `"qwen-coder@alibabacloud.com"`                   | backfill    |
| Crush                | `"Generated with Crush"`                          | backfill    |
| Lovable              | `author:lovable-dev[bot]`                         | backfill    |
| Factory Droid        | `"factory-droid[bot]"`                            | backfill    |
| Warp (Oz)            | `"oz-agent@warp.dev"`                             | backfill    |
| JetBrains Junie      | `author:jetbrains-junie[bot]` (no longer fetched) | until 07/26 |

"backfill" marks signatures added in December 2026 whose history was filled in afterwards with `src/backfill-agents.ts` (see below). Copilot's two rows are added together in the charts, and so are Codex's.

PRs are matched by branch prefix (`head:claude/`, `head:codex/`, `head:copilot/`, `head:cursor/`, `head:opencode/`) or by bot author (Devin, Jules, Amazon Q); see `src/pr-agents.ts`.

### Data corrections

- **JetBrains Junie, from 2026-07-27:** the `jetbrains-junie[bot]` account no longer exists, and GitHub's search ignores an `author:` filter for an unknown login instead of returning nothing. The Junie query therefore counted every public commit of the day, which pushed "other agents" far above 100% in the commit share chart. `src/fix_commit_totals.py` now drops any agent row above 50% of the day's total from `commit-data/` (raw data stays untouched), and the fetch scripts skip `author:` logins that do not exist (`src/query-guard.ts`).
- **GitHub Copilot, from mid-November 2026:** Copilot's commits and PRs mostly stopped being authored by `copilot-swe-agent[bot]`. Commits now carry it as a co-author trailer, and PRs are opened under the user's account on a `copilot/` branch. The tracker counts both forms; history was backfilled with the new queries.

### Backfilling a new agent

Add the agent to `src/commit-agents.ts` (or `src/pr-agents.ts`), then run the "Backfill agent history" workflow, or locally:

```bash
GITHUB_TOKEN=... bun run src/backfill-agents.ts commits codex_cli,qwen 2025-01-01 2026-11-29
```

It only adds or replaces the given agents' rows; totals and other agents stay as they were.

## Query the Data with DuckDB

Since the data lives in this repo in CSV files, you can use [DuckDB](https://duckdb.org/) to query it.

```sql
SELECT * FROM read_csv('commit-data/*.csv');
```

```sql
-- Daily agent percentages
SELECT
  date,
  query AS agent,
  count,
  count * 100.0 / SUM(count) FILTER (WHERE query = 'total') OVER (PARTITION BY date) AS pct
FROM read_csv('commit-data/*.csv')
WHERE query NOT LIKE 'total%'
ORDER BY date, count DESC;
```

## Run Locally

```bash
# Fetch a single day
GITHUB_TOKEN=ghp_... bun run src/fetch-commits.ts 2026-02-14

# Fetch a date range (inclusive)
GITHUB_TOKEN=ghp_... bun run src/fetch-commits.ts 2025-02-17 2026-02-15

# Apply outlier correction
uv run python3 src/fix_commit_totals.py --apply

# Generate charts from existing data
bun run src/chart.ts
bun run src/commit-share-chart.ts
bun run src/pr-share-chart.ts
bun run src/claude-dual-chart.ts
uv run python3 src/generate_weekly_summary.py
bun run src/total-activity-chart.ts
```

## Backfill

At ~30 requests/min (GitHub search API rate limit), each day requires 37 queries (24 hourly windows + 13 agents), so backfilling runs at ~1 day/minute (~6 hours for a full year).

```bash
GITHUB_TOKEN=ghp_... bun run src/fetch-commits.ts 2025-02-17 2026-02-15
```
