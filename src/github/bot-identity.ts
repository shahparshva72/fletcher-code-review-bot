import type { AppOctokit } from "./types.js";

let cachedBotLogin: string | undefined;

/** Resolve the GitHub App bot login, e.g. `my-app[bot]`. Cached after first call. */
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
  user: { type?: string | null; login?: string | null; id?: number | null } | null;
}

/** True when a comment was posted by this app and carries our hidden marker. */
export function isOwnedBotComment(
  comment: CommentAuthor,
  botLogin: string,
  marker: string,
): boolean {
  if (!comment.body?.includes(marker)) return false;

  const user = comment.user;
  if (!user || user.type !== "Bot" || !user.login) return false;

  return user.login === botLogin;
}

/** Reset cached identity — for tests only. */
export function resetBotLoginCacheForTests(): void {
  cachedBotLogin = undefined;
}
