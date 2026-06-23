import type { Context } from "probot";
import { DEFAULT_REPO_CONFIG, parseRepoConfig, type RepoConfig } from "../config.js";

type PullRequestRepoRef = {
  head: { repo?: { full_name?: string } | null };
  base: { repo?: { full_name?: string } | null };
};

export function isSameRepoPullRequest(pr: PullRequestRepoRef): boolean {
  return pr.head.repo?.full_name === pr.base.repo?.full_name;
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
    // 404 (no config file) or any read error → defaults.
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
