import { describe, expect, it } from "vitest";
import { matchesAny } from "./glob.js";

describe("matchesAny", () => {
  it("matches a single-segment wildcard within a path segment", () => {
    expect(matchesAny("src/index.ts", ["*.ts"])).toBe(false);
    expect(matchesAny("index.ts", ["*.ts"])).toBe(true);
  });

  it("matches across path separators with **", () => {
    expect(matchesAny("src/deep/nested/file.ts", ["**/*.ts"])).toBe(true);
    expect(matchesAny("file.ts", ["**/*.ts"])).toBe(true);
  });

  it("respects directory prefixes", () => {
    expect(matchesAny("node_modules/foo/index.js", ["node_modules/**"])).toBe(true);
    expect(matchesAny("src/foo.js", ["node_modules/**"])).toBe(false);
  });

  it("matches .d.ts exclusion pattern", () => {
    expect(matchesAny("src/types.d.ts", ["**/*.d.ts"])).toBe(true);
    expect(matchesAny("src/types.ts", ["**/*.d.ts"])).toBe(false);
  });

  it("returns false when no pattern matches", () => {
    expect(matchesAny("src/app.tsx", ["**/*.ts", "**/*.js"])).toBe(false);
  });

  it("supports the ? single-character wildcard", () => {
    expect(matchesAny("a.ts", ["?.ts"])).toBe(true);
    expect(matchesAny("ab.ts", ["?.ts"])).toBe(false);
  });
});
