import type { Context } from "probot";
import { DEFAULT_REPO_CONFIG, parseRepoConfig, type RepoConfig } from "../config.js";

/**
 * Fork PRs can mutate `.fletcher.yml` on the head branch to disable the bot or
 * inflate limits. Same-repo PRs are treated as trusted for config overrides.
 */
export function isSameRepoPullRequest(
  pr: Context<"pull_request">["payload"]["pull_request"],
): boolean {
  return pr.head.repo?.full_name === pr.base.repo.full_name;
}

async function fetchRepoConfigYaml(
  context: Context<"pull_request">,
  ref: string,
): Promise<string | undefined> {
  const { owner, repo } = context.repo();

  try {
    const res = await context.octokit.rest.repos.getContent({
      owner,
      repo,
      path: ".fletcher.yml",
      ref,
    });

    if (!Array.isArray(res.data) && "content" in res.data && res.data.content) {
      return Buffer.from(res.data.content, "base64").toString("utf8");
    }
  } catch {
    // 404 (no config file) or any read error → caller falls back to defaults.
  }

  return undefined;
}

/**
 * Load `.fletcher.yml` from the PR base branch by default. Head-branch config is
 * honored only for same-repo PRs. Missing or unreadable config silently falls
 * back to defaults — configuration should never be the reason a review fails.
 */
export async function loadRepoConfig(context: Context<"pull_request">): Promise<RepoConfig> {
  const pr = context.payload.pull_request;
  const ref = isSameRepoPullRequest(pr) ? pr.head.sha : pr.base.sha;
  const yamlText = await fetchRepoConfigYaml(context, ref);

  return yamlText ? parseRepoConfig(yamlText) : DEFAULT_REPO_CONFIG;
}
