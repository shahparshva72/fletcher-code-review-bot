import { describe, expect, it } from "vitest";
import { MAX_MAX_FILES, parseRepoConfig } from "./config.js";

describe("parseRepoConfig", () => {
  it("caps maxFiles at the hard ceiling", () => {
    const config = parseRepoConfig("maxFiles: 9999");
    expect(config.maxFiles).toBe(MAX_MAX_FILES);
  });
});
