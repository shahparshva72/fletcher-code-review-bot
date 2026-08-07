import { describe, expect, it } from "vitest";
import { deriveApprovability } from "./approvability.js";
import type { Finding } from "./schema.js";

const finding = (severity: Finding["severity"]): Finding => ({
  file: "a.ts",
  line: 1,
  pass: "type-discipline",
  severity,
  title: "t",
  body: "b",
});

describe("deriveApprovability", () => {
  it("is 100 with no findings", () => {
    expect(deriveApprovability([])).toBe(100);
  });

  it("a single CRITICAL caps below mergeable", () => {
    expect(deriveApprovability([finding("CRITICAL")])).toBe(60);
  });

  it("a CRITICAL plus a MAJOR lands in substantial-rework territory", () => {
    expect(deriveApprovability([finding("CRITICAL"), finding("MAJOR")])).toBe(45);
  });

  it("never goes below 0", () => {
    expect(deriveApprovability(Array(10).fill(finding("CRITICAL")))).toBe(0);
  });

  it("never exceeds 100", () => {
    expect(deriveApprovability([])).toBeLessThanOrEqual(100);
  });

  it("nitpicks barely move the needle", () => {
    expect(deriveApprovability([finding("NITPICK"), finding("NITPICK")])).toBe(98);
  });

  it("accumulates across mixed severities", () => {
    const findings = [
      finding("MAJOR"),
      finding("MAJOR"),
      finding("MINOR"),
      finding("NITPICK"),
    ];
    // 100 - 15 - 15 - 4 - 1 = 65
    expect(deriveApprovability(findings)).toBe(65);
  });
});
