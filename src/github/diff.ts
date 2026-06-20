import parseDiff from "parse-diff";
import type { RepoConfig } from "../config.js";
import type { AppOctokit } from "./types.js";
import { matchesAny } from "../util/glob.js";

export interface ReviewFile {
  /** Repository-relative path (new path). */
  path: string;
  /** Raw unified diff patch for this file, as returned by GitHub. */
  patch: string;
  /**
   * Annotated diff: each added line is prefixed with its NEW line number so the
   * model can anchor findings to commentable lines precisely.
   */
  annotatedPatch: string;
  /** Set of NEW-file line numbers that were added and are therefore commentable. */
  commentableLines: Set<number>;
}

export interface PullRequestDiff {
  files: ReviewFile[];
  /** Files skipped because the PR exceeded `maxFiles`, for reporting. */
  truncated: boolean;
  totalChangedFiles: number;
}

interface FetchArgs {
  octokit: AppOctokit;
  owner: string;
  repo: string;
  pull_number: number;
  config: RepoConfig;
}

/**
 * Build the annotated patch and the set of commentable line numbers from a
 * single file's unified diff. GitHub only accepts inline comments on lines that
 * appear in the diff; added lines (right side) are the safe target.
 */
function annotate(patch: string): Pick<ReviewFile, "annotatedPatch" | "commentableLines"> {
  const commentableLines = new Set<number>();
  const parsed = parseDiff(`--- a\n+++ b\n${patch}`)[0];
  const lines: string[] = [];

  for (const chunk of parsed?.chunks ?? []) {
    lines.push(chunk.content);
    for (const change of chunk.changes) {
      if (change.type === "add") {
        const ln = (change as { ln: number }).ln;
        commentableLines.add(ln);
        lines.push(`${String(ln).padStart(6)} + ${change.content.slice(1)}`);
      } else if (change.type === "del") {
        lines.push(`       - ${change.content.slice(1)}`);
      } else {
        const ln = (change as { ln2?: number; ln?: number }).ln2 ?? (change as { ln?: number }).ln;
        lines.push(`${String(ln ?? "").padStart(6)}   ${change.content.slice(1)}`);
      }
    }
  }

  return { annotatedPatch: lines.join("\n"), commentableLines };
}

/**
 * Fetch the PR's changed files, filter to reviewable source files per the repo
 * config, and prepare annotated diffs for the reviewer.
 */
export async function fetchPullRequestDiff({
  octokit,
  owner,
  repo,
  pull_number,
  config,
}: FetchArgs): Promise<PullRequestDiff> {
  const rawFiles = await octokit.paginate(octokit.rest.pulls.listFiles, {
    owner,
    repo,
    pull_number,
    per_page: 100,
  });

  const reviewable = rawFiles.filter((file) => {
    if (file.status === "removed") return false;
    if (!file.patch) return false; // binary or too-large files have no patch
    if (!matchesAny(file.filename, config.include)) return false;
    if (matchesAny(file.filename, config.exclude)) return false;
    return true;
  });

  const truncated = reviewable.length > config.maxFiles;
  const selected = reviewable.slice(0, config.maxFiles);

  const files: ReviewFile[] = selected.map((file) => {
    const { annotatedPatch, commentableLines } = annotate(file.patch!);
    return {
      path: file.filename,
      patch: file.patch!,
      annotatedPatch,
      commentableLines,
    };
  });

  return {
    files,
    truncated,
    totalChangedFiles: reviewable.length,
  };
}
