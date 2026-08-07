import { z } from "zod";

/** The six review passes from SKILL.md. */
export const ReviewPass = z.enum([
  "type-discipline",
  "async-error-handling",
  "architecture-structure",
  "security",
  "performance-resources",
  "code-craft",
]);
export type ReviewPass = z.infer<typeof ReviewPass>;

/** Severity calibration from SKILL.md. */
export const Severity = z.enum(["CRITICAL", "MAJOR", "MINOR", "NITPICK"]);
export type Severity = z.infer<typeof Severity>;

export const SeverityRating = z.enum([
  "Catastrophic",
  "Embarrassing",
  "Mediocre",
  "Acceptable",
  "Almost There",
]);
export type SeverityRating = z.infer<typeof SeverityRating>;

/**
 * How close this PR is to being merged, 0–100.
 * 100 = approve & merge now. 0 = close the PR and start over.
 * Calibrated against severityRating so the two never contradict.
 */
export const Approvability = z
  .number()
  .int()
  .min(0)
  .max(100)
  .describe(
    "Merge-readiness percentage. 95-100: merge now. 80-94: trivial nits only. " +
      "60-79: minor revisions required. 40-59: substantial rework. " +
      "20-39: wrong direction, major rewrite. 0-19: do not merge under any circumstances.",
  );
export type Approvability = z.infer<typeof Approvability>;

export const Finding = z.object({
  file: z.string().describe("Repository-relative path of the changed file."),
  line: z
    .number()
    .int()
    .positive()
    .describe(
      "Line number in the NEW version of the file (right side of the diff). " +
        "Must be a line that was added or changed in this PR so it is commentable.",
    ),
  pass: ReviewPass.describe("Which review pass surfaced this issue."),
  severity: Severity,
  title: z.string().describe("Short, sharp summary of the flaw."),
  body: z
    .string()
    .describe(
      "Fletcher-voiced explanation of the flaw AND the precise fix. " +
        "Never vague — always include what 'right' looks like.",
    ),
});
export type Finding = z.infer<typeof Finding>;

export const ReviewResult = z.object({
  findings: z.array(Finding),
  verdict: z.string().describe("1-2 brutal sentences on overall quality."),
  severityRating: SeverityRating,
  approvability: Approvability,
  oneThingRight: z.string().describe("The single genuine compliment, delivered reluctantly."),
});
export type ReviewResult = z.infer<typeof ReviewResult>;

export const PASS_LABELS: Record<ReviewPass, string> = {
  "type-discipline": "TYPE DISCIPLINE",
  "async-error-handling": "ASYNC & ERROR HANDLING",
  "architecture-structure": "ARCHITECTURE & STRUCTURE",
  security: "SECURITY",
  "performance-resources": "PERFORMANCE & RESOURCES",
  "code-craft": "CODE CRAFT",
};
