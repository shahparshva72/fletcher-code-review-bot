import type { AppOctokit } from "./types.js";
import type { ReviewOutput } from "../review/reviewer.js";
import { PASS_LABELS, type Finding, type Severity } from "../review/schema.js";
import { isOwnedBotComment, resolveBotLogin } from "./bot-identity.js";

/** Hidden marker so we can find and replace our own comments on re-review. */
const MARKER = "<!-- fletcher-review-bot -->";

const SEVERITY_ORDER: Severity[] = ["CRITICAL", "MAJOR", "MINOR", "NITPICK"];

const RATING_BOXES = [
  "Catastrophic",
  "Embarrassing",
  "Mediocre",
  "Acceptable",
  "Almost There",
] as const;

interface PostArgs {
  octokit: AppOctokit;
  owner: string;
  repo: string;
  pull_number: number;
  commit_id: string;
  output: ReviewOutput;
  truncated: boolean;
  totalChangedFiles: number;
}

function inlineBody(finding: Finding): string {
  return (
    `${MARKER}\n` +
    `**[${finding.severity} · ${PASS_LABELS[finding.pass]}]** ${finding.title}\n\n` +
    finding.body
  );
}

function severityCounts(findings: Finding[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { CRITICAL: 0, MAJOR: 0, MINOR: 0, NITPICK: 0 };
  for (const f of findings) counts[f.severity]++;
  return counts;
}

function buildSummary(args: PostArgs): string {
  const { output, truncated, totalChangedFiles } = args;
  const counts = severityCounts(output.findings);

  const ratingLine = RATING_BOXES.map(
    (r) => `${r === output.severityRating ? "[x]" : "[ ]"} ${r}`,
  ).join("   ");

  const breakdown = SEVERITY_ORDER.filter((s) => counts[s] > 0)
    .map((s) => `${s}: ${counts[s]}`)
    .join(" · ");

  const lines = [
    MARKER,
    "## FLETCHER REVIEW",
    "",
    `> ${output.verdict}`,
    "",
    `**Context detected:** ${output.context}`,
    `**Findings:** ${output.findings.length === 0 ? "none — but don't get comfortable" : breakdown}`,
    "",
    `**Verdict:** ${ratingLine}`,
  ];

  if (truncated) {
    lines.push(
      "",
      `_This PR changed ${totalChangedFiles} reviewable files; I reviewed the first batch. Smaller PRs. Not my tempo._`,
    );
  }

  lines.push(
    "",
    "---",
    "**ONE THING YOU DID RIGHT** (don't let it go to your head):",
    output.oneThingRight,
  );

  return lines.join("\n");
}

/** Remove our previous inline review comments so re-reviews don't pile up. */
async function deletePriorInlineComments(args: PostArgs, botLogin: string): Promise<void> {
  const { octokit, owner, repo, pull_number } = args;
  const comments = await octokit.paginate(octokit.rest.pulls.listReviewComments, {
    owner,
    repo,
    pull_number,
    per_page: 100,
  });

  for (const comment of comments) {
    if (isOwnedBotComment(comment, botLogin, MARKER)) {
      await octokit.rest.pulls.deleteReviewComment({ owner, repo, comment_id: comment.id });
    }
  }
}

/** Upsert a single sticky summary comment on the PR conversation. */
async function upsertSummary(args: PostArgs, body: string, botLogin: string): Promise<void> {
  const { octokit, owner, repo, pull_number } = args;
  const comments = await octokit.paginate(octokit.rest.issues.listComments, {
    owner,
    repo,
    issue_number: pull_number,
    per_page: 100,
  });

  const existing = comments.find((comment) => isOwnedBotComment(comment, botLogin, MARKER));
  if (existing) {
    await octokit.rest.issues.updateComment({ owner, repo, comment_id: existing.id, body });
  } else {
    await octokit.rest.issues.createComment({ owner, repo, issue_number: pull_number, body });
  }
}

/**
 * Post the review: a sticky summary comment plus fresh inline findings.
 * Idempotent across `synchronize` events — prior bot inline comments are
 * cleared and the summary is updated in place rather than duplicated.
 */
export async function postReview(args: PostArgs): Promise<void> {
  const { octokit, owner, repo, pull_number, commit_id, output } = args;
  const botLogin = await resolveBotLogin(octokit);

  await deletePriorInlineComments(args, botLogin);

  if (output.findings.length > 0) {
    await octokit.rest.pulls.createReview({
      owner,
      repo,
      pull_number,
      commit_id,
      event: "COMMENT",
      comments: output.findings.map((finding) => ({
        path: finding.file,
        line: finding.line,
        side: "RIGHT",
        body: inlineBody(finding),
      })),
    });
  }

  await upsertSummary(args, buildSummary(args), botLogin);
}
