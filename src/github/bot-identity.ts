import type { AppOctokit } from "./types.js";

let cachedBotLogin: string | undefined;

export async function resolveBotLogin(octokit: AppOctokit): Promise<string> {
  if (cachedBotLogin) return cachedBotLogin;

  const { data } = await octokit.rest.apps.getAuthenticated();
  if (!data?.slug) {
    throw new Error("Could not resolve GitHub App bot identity.");
  }
  cachedBotLogin = `${data.slug}[bot]`;
  return cachedBotLogin;
}

interface CommentAuthor {
  body?: string | null;
  user: { type?: string | null; login?: string | null } | null;
}

export function isOwnedBotComment(
  comment: CommentAuthor,
  botLogin: string,
  marker: string,
): boolean {
  if (!comment.body?.includes(marker)) return false;
  return comment.user?.type === "Bot" && comment.user.login === botLogin;
}
