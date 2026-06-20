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
