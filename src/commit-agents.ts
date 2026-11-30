// Agent definitions for GitHub commit search queries.
//
// There are three detection patterns, depending on how each agent makes commits:
//
// 1. "author:bot-name[bot]" — The agent operates as a GitHub App and IS the
//    commit author. These are precise with essentially no false positives.
//
// 2. Bare text search (email/domain) — The agent commits under the human user's
//    identity but adds a Co-Authored-By trailer to the commit message. Bare text
//    queries search the commit message body and match these trailers.
//
// 3. "author-email:addr" — The agent IS the commit author but isn't a GitHub App,
//    so we match by the raw git author email instead of by GitHub username.

export interface Agent {
  name: string; // display name, e.g. "Claude Code"
  key: string; // CSV identifier, e.g. "claude"
  query: string; // GitHub search query fragment
}

export const AGENTS: Agent[] = [
  // Co-Authored-By trailer: "Co-authored-by: Claude <noreply@anthropic.com>"
  // Catches CLI (Claude Code) usage. Misses web-authored commits where the
  // email is only in git metadata, but that's a small subset.
  { name: "Claude Code", key: "claude", query: "noreply@anthropic.com" },

  // GitHub App bot — commit author is copilot-swe-agent[bot]
  { name: "GitHub Copilot", key: "copilot", query: "author:copilot-swe-agent[bot]" },

  // Copilot coding agent as co-author. When a Copilot PR is squash-merged, the merge commit
  // is authored by the human and lists "copilot-swe-agent[bot] <198982749+Copilot@...>" as
  // Co-authored-by. Around 2026-11-14 most Copilot commits moved from the author query above
  // to this trailer (author matches fell from ~1,300/day to ~50/day). Charts add both keys.
  // The two overlap only where a bot-authored commit also carries its own trailer (rare).
  {
    name: "GitHub Copilot (co-author)",
    key: "copilot_coauthor",
    query: '"198982749+Copilot@users.noreply.github.com"',
  },

  // GitHub App bot — commit author is devin-ai-integration[bot]
  { name: "Devin AI", key: "devin", query: "author:devin-ai-integration[bot]" },

  // Co-Authored-By trailer contains "noreply@aider.chat". Older versions used
  // an "(aider)" author name suffix in git metadata (not searchable via bare
  // text), but most active usage is on recent versions.
  { name: "Aider", key: "aider", query: "aider.chat" },

  // GitHub App bot — commit author is chatgpt-codex-connector[bot] (cloud).
  // Codex CLI commits are invisible (no markers), but cloud is the main product.
  { name: "OpenAI Codex", key: "codex", query: "author:chatgpt-codex-connector[bot]" },

  // Codex CLI adds "Co-authored-by: Codex <noreply@openai.com>" (sometimes with the model
  // name, e.g. "Codex (gpt-6-luna)") since openai/codex#11617 (Feb 2026), configurable via
  // `commit_attribution` in ~/.codex/config.toml. Earlier CLI commits carry no marker.
  { name: "OpenAI Codex (CLI)", key: "codex_cli", query: '"noreply@openai.com"' },

  // Co-Authored-By trailer: "Co-authored-by: opencode <noreply@opencode.ai>"
  { name: "OpenCode", key: "opencode", query: "noreply@opencode.ai" },

  // Cursor has two agent modes with different commit signatures:
  //
  // Editor Agent (in-IDE): adds Co-Authored-By trailer with cursoragent@cursor.com.
  // Bare text matches the trailer in the commit message.
  { name: "Cursor (Editor)", key: "cursor_editor", query: "cursoragent@cursor.com" },
  // Background Agent (remote VM): commits as "Cursor Agent <cursoragent@cursor.com>".
  // Uses author-email: to match the git author field (not in the commit message).
  { name: "Cursor (Background)", key: "cursor_bg", query: "author-email:cursoragent@cursor.com" },

  // GitHub App bot — commit author is google-labs-jules[bot]
  { name: "Google Jules", key: "jules", query: "author:google-labs-jules[bot]" },

  // GitHub App bot — commit author is amazon-q-developer[bot]
  { name: "Amazon Q", key: "amazonq", query: "author:amazon-q-developer[bot]" },

  // Co-Authored-By trailer: "Co-authored-by: Amp <amp@ampcode.com>"
  // Amp is the successor to Sourcegraph Cody.
  { name: "Amp (Sourcegraph)", key: "amp", query: "amp@ampcode.com" },

  // Co-Authored-By trailer: "Co-authored-by: Windsurf <windsurf@codeium.com>"
  // Windsurf's Cascade agent adds this trailer when committing from the IDE.
  { name: "Windsurf", key: "windsurf", query: "windsurf@codeium.com" },

  // JetBrains Junie is no longer tracked. Its bot account jetbrains-junie[bot] no longer
  // exists (matches fell to 0 in March 2026), and from 2026-07-27 GitHub ignored the unknown
  // login and returned every commit of the day. The junie-github-actions[bot] account of the
  // current Junie GitHub Action authors no public commits. Historical "junie" rows remain.

  // Qwen Code adds "Co-authored-by: Qwen-Coder <qwen-coder@alibabacloud.com>" by default
  // (setting git.gitCoAuthor; QwenLM/qwen-code#1228).
  { name: "Qwen Code", key: "qwen", query: '"qwen-coder@alibabacloud.com"' },

  // Crush (Charm) ends commit messages with "💘 Generated with Crush" by default, next to an
  // "Assisted-by: <model> via Crush" trailer (github.com/charmbracelet/crush).
  { name: "Crush", key: "crush", query: '"Generated with Crush"' },

  // GitHub App bot — Lovable's commits are authored by lovable-dev[bot] (renamed from
  // gpt-engineer-app[bot]; the old login no longer resolves and must not be used).
  { name: "Lovable", key: "lovable", query: "author:lovable-dev[bot]" },

  // Google Antigravity adds "Co-authored-by: Antigravity <model> <noreply@google.com>".
  // Both words must appear, since noreply@google.com alone is used by other Google tooling.
  // Antigravity is also the named successor of Google Jules (shut down by 2026-12-31).
  { name: "Google Antigravity", key: "antigravity", query: '"Antigravity" "noreply@google.com"' },

  // Factory's Droid commits as, or adds a Co-authored-by trailer for, factory-droid[bot]
  // <138933559+factory-droid[bot]@users.noreply.github.com>. The text query catches both.
  { name: "Factory Droid", key: "factory", query: '"factory-droid[bot]"' },

  // Warp's agent (Oz) adds "Co-authored-by: Oz <oz-agent@warp.dev>".
  { name: "Warp (Oz)", key: "warp", query: '"oz-agent@warp.dev"' },
];
