import { describe, expect, it } from "vitest";
import { isSameRepoPullRequest } from "./repo-config.js";

describe("isSameRepoPullRequest", () => {
  it("returns true when head and base repos match", () => {
    const pr = {
      head: { repo: { full_name: "acme/app" } },
      base: { repo: { full_name: "acme/app" } },
    } as Parameters<typeof isSameRepoPullRequest>[0];

    expect(isSameRepoPullRequest(pr)).toBe(true);
  });

  it("returns false for fork PRs", () => {
    const pr = {
      head: { repo: { full_name: "forker/app" } },
      base: { repo: { full_name: "acme/app" } },
    } as Parameters<typeof isSameRepoPullRequest>[0];

    expect(isSameRepoPullRequest(pr)).toBe(false);
  });

  it("returns false when head repo is missing", () => {
    const pr = {
      head: { repo: null },
      base: { repo: { full_name: "acme/app" } },
    } as Parameters<typeof isSameRepoPullRequest>[0];

    expect(isSameRepoPullRequest(pr)).toBe(false);
  });

  it("returns false when base repo is missing", () => {
    const pr = {
      head: { repo: { full_name: "acme/app" } },
      base: { repo: null },
    } as Parameters<typeof isSameRepoPullRequest>[0];

    expect(isSameRepoPullRequest(pr)).toBe(false);
  });
});
