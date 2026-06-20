import type { Context } from "probot";
import { DEFAULT_REPO_CONFIG, parseRepoConfig, type RepoConfig } from "../config.js";

/**
 * Load `.fletcher.yml` from the head ref of the PR. Missing or unreadable
 * config silently falls back to defaults — configuration should never be the
 * reason a review fails to run.
 */
export async function loadRepoConfig(context: Context<"pull_request">): Promise<RepoConfig> {
  const { owner, repo } = context.repo();
  const ref = context.payload.pull_request.head.sha;

  try {
    const res = await context.octokit.rest.repos.getContent({
      owner,
      repo,
      path: ".fletcher.yml",
      ref,
    });

    if (!Array.isArray(res.data) && "content" in res.data && res.data.content) {
      const text = Buffer.from(res.data.content, "base64").toString("utf8");
      return parseRepoConfig(text);
    }
  } catch {
    // 404 (no config file) or any read error → defaults.
  }

  return DEFAULT_REPO_CONFIG;
}
