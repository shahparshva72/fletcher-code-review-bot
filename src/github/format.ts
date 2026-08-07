/**
 * Formatting helpers for the Fletcher PR summary comment.
 * Kept Octokit-free so they can be unit-tested without a GitHub client.
 */

/** 10-cell block bar, Fletcher-approved: no participation trophies. */
export function approvabilityBar(score: number): string {
  const clamped = Math.max(0, Math.min(100, score));
  const filled = Math.round(clamped / 10);
  return "█".repeat(filled) + "░".repeat(10 - filled);
}

/** Short, in-persona line paired with the approvability percentage. */
export function approvabilityRemark(score: number): string {
  if (score >= 95) return "Merge it. Don't make me say that twice.";
  if (score >= 80) return "Fix the nits. Then we talk.";
  if (score >= 60) return "Revisions. Then re-review.";
  if (score >= 40) return "Substantial rework. Again.";
  if (score >= 20) return "Wrong direction. Major rewrite.";
  return "Not merging. Not at this tempo.";
}

/** Full `Approvability:` line as it appears in the sticky summary. */
export function approvabilityLine(score: number): string {
  return `**Approvability:** ${approvabilityBar(score)} ${score}% — ${approvabilityRemark(score)}`;
}
