import type { Probot, Context } from "probot";
import type { EnvConfig } from "./config.js";
import { fetchPullRequestDiff } from "./github/diff.js";
import { loadRepoConfig } from "./github/repo-config.js";
import { postReview } from "./github/comments.js";
import { reviewFiles } from "./review/reviewer.js";

async function handlePullRequest(context: Context<"pull_request">, env: EnvConfig): Promise<void> {
  const { owner, repo } = context.repo();
  const pr = context.payload.pull_request;
  const log = context.log;

  if (pr.draft) {
    log.info({ pr: pr.number }, "Skipping draft PR");
    return;
  }

  const repoConfig = await loadRepoConfig(context);
  if (!repoConfig.enabled) {
    log.info({ pr: pr.number }, "Fletcher disabled via .fletcher.yml");
    return;
  }

  const diff = await fetchPullRequestDiff({
    octokit: context.octokit,
    owner,
    repo,
    pull_number: pr.number,
    config: repoConfig,
  });

  if (diff.files.length === 0) {
    log.info({ pr: pr.number }, "No reviewable TypeScript changes");
    return;
  }

  log.info({ pr: pr.number, files: diff.files.length }, "Running Fletcher review");

  const output = await reviewFiles({
    files: diff.files,
    config: env,
    log,
    prTitle: pr.title,
    prBody: pr.body ?? "",
  });

  await postReview({
    octokit: context.octokit,
    owner,
    repo,
    pull_number: pr.number,
    commit_id: pr.head.sha,
    output,
    truncated: diff.truncated,
    totalChangedFiles: diff.totalChangedFiles,
  });

  log.info(
    { pr: pr.number, findings: output.findings.length, rating: output.severityRating },
    "Fletcher review posted",
  );
}

/**
 * Build the Probot application. The validated LLM env config is injected so the
 * app stays a pure function of its dependencies.
 */
export function createApp(env: EnvConfig) {
  return (app: Probot): void => {
    app.on(
      ["pull_request.opened", "pull_request.reopened", "pull_request.synchronize"],
      async (context) => {
        try {
          await handlePullRequest(context, env);
        } catch (error) {
          context.log.error({ err: error }, "Fletcher review failed");
        }
      },
    );
  };
}
