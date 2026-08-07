import { generateObject, NoObjectGeneratedError } from "ai";
import type { Logger } from "probot";
import type { EnvConfig } from "../config.js";
import type { ReviewFile } from "../github/diff.js";
import { detectContext, type ContextDetection } from "../context/detect.js";
import { resolveModel } from "./provider.js";
import { loadFletcherSystemPrompt } from "./skill.js";
import { ReviewResult, type Finding } from "./schema.js";
import { deriveApprovability } from "./approvability.js";

/** Rough character budget per LLM request; PRs above this are reviewed in chunks. */
const CHUNK_CHAR_BUDGET = 45_000;

export interface ReviewOutput {
  findings: Finding[];
  verdict: string;
  severityRating: ReviewResult["severityRating"];
  approvability: number;
  oneThingRight: string;
  context: ContextDetection["context"];
}

interface ReviewArgs {
  files: ReviewFile[];
  config: EnvConfig;
  log: Logger;
  prTitle: string;
  prBody: string;
}

/** Group files into chunks that fit within the per-request character budget. */
function chunkFiles(files: ReviewFile[]): ReviewFile[][] {
  const chunks: ReviewFile[][] = [];
  let current: ReviewFile[] = [];
  let size = 0;

  for (const file of files) {
    const fileSize = file.annotatedPatch.length + file.path.length;
    if (current.length > 0 && size + fileSize > CHUNK_CHAR_BUDGET) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(file);
    size += fileSize;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

function renderFiles(files: ReviewFile[]): string {
  return files
    .map(
      (file) =>
        `### FILE: ${file.path}\n` +
        "Line numbers shown are NEW-file lines. Only `+` (added) lines are commentable.\n" +
        "```diff\n" +
        file.annotatedPatch +
        "\n```",
    )
    .join("\n\n");
}

function buildUserPrompt(
  files: ReviewFile[],
  detection: ContextDetection,
  prTitle: string,
  prBody: string,
): string {
  return [
    `Detected codebase context: ${detection.context.toUpperCase()}.`,
    `Emphasis for this review: ${detection.emphasis}`,
    "",
    `Pull request title: ${prTitle}`,
    prBody ? `Pull request description:\n${prBody}` : "Pull request description: (none)",
    "",
    "Review the following changed files. Apply all six passes. Anchor every",
    "finding to a real added line number from the diff below. If a pass surfaces",
    "nothing, simply omit findings for it.",
    "",
    renderFiles(files),
  ].join("\n");
}

/** Keep only findings that point at a line GitHub will actually let us comment on. */
function filterCommentable(findings: Finding[], files: ReviewFile[], log: Logger): Finding[] {
  const byPath = new Map(files.map((f) => [f.path, f.commentableLines]));
  return findings.filter((finding) => {
    const lines = byPath.get(finding.file);
    if (!lines) {
      log.debug({ file: finding.file }, "Dropping finding for file not in this chunk");
      return false;
    }
    if (!lines.has(finding.line)) {
      log.debug(
        { file: finding.file, line: finding.line },
        "Dropping finding anchored to a non-commentable line",
      );
      return false;
    }
    return true;
  });
}

/**
 * Run the full Fletcher review over a PR's files. Detects context once, chunks
 * the diff to respect token limits, calls the model per chunk with structured
 * output, and merges the results. The verdict comes from the first chunk's
 * overall assessment; findings accumulate across chunks.
 */
export async function reviewFiles({
  files,
  config,
  log,
  prTitle,
  prBody,
}: ReviewArgs): Promise<ReviewOutput> {
  const detection = detectContext(files.map((f) => ({ path: f.path, content: f.annotatedPatch })));
  const model = resolveModel(config);
  const system = loadFletcherSystemPrompt();
  const chunks = chunkFiles(files);

  const allFindings: Finding[] = [];
  let verdict = "";
  let severityRating: ReviewResult["severityRating"] = "Mediocre";
  let approvability: number | undefined;
  let oneThingRight = "";

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    const prompt = buildUserPrompt(chunk, detection, prTitle, prBody);

    try {
      const { object } = await generateObject({
        model,
        schema: ReviewResult,
        system,
        prompt,
        maxRetries: 2,
      });

      allFindings.push(...filterCommentable(object.findings, chunk, log));

      // Take the verdict from the first chunk; it sets the tone for the PR.
      if (i === 0) {
        verdict = object.verdict;
        severityRating = object.severityRating;
        approvability = object.approvability;
        oneThingRight = object.oneThingRight;
      }
    } catch (error) {
      if (NoObjectGeneratedError.isInstance(error)) {
        log.warn({ chunk: i }, "Model failed to produce structured output for chunk");
        continue;
      }
      throw error;
    }
  }

  return {
    findings: allFindings,
    verdict: verdict || "Reviewed. The structure held together better than your last attempt.",
    severityRating,
    approvability: approvability ?? deriveApprovability(allFindings),
    oneThingRight: oneThingRight || "You shipped something. That's a start. Don't celebrate.",
    context: detection.context,
  };
}
