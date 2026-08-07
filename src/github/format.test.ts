import { describe, expect, it } from "vitest";
import { approvabilityBar, approvabilityLine, approvabilityRemark } from "./format.js";

describe("approvabilityBar", () => {
  it("renders a full bar at 100", () => {
    expect(approvabilityBar(100)).toBe("██████████");
  });

  it("renders an empty bar at 0", () => {
    expect(approvabilityBar(0)).toBe("░░░░░░░░░░");
  });

  it("rounds to the nearest cell", () => {
    expect(approvabilityBar(74)).toBe("███████░░░"); // 7.4 → 7 filled
    expect(approvabilityBar(75)).toBe("████████░░"); // 7.5 → 8 filled (round half up)
    expect(approvabilityBar(76)).toBe("████████░░"); // 7.6 → 8 filled
  });

  it("clamps out-of-range scores", () => {
    expect(approvabilityBar(150)).toBe("██████████");
    expect(approvabilityBar(-20)).toBe("░░░░░░░░░░");
  });
});

describe("approvabilityRemark", () => {
  it("has a distinct line for every band", () => {
    expect(approvabilityRemark(97)).toContain("Merge it");
    expect(approvabilityRemark(85)).toContain("nits");
    expect(approvabilityRemark(70)).toContain("Revisions");
    expect(approvabilityRemark(50)).toContain("rework");
    expect(approvabilityRemark(30)).toContain("Wrong direction");
    expect(approvabilityRemark(5)).toContain("Not merging");
  });
});

describe("approvabilityLine", () => {
  it("includes bar, percentage, and remark", () => {
    const line = approvabilityLine(72);
    expect(line).toContain("**Approvability:**");
    expect(line).toContain("72%");
    expect(line).toContain("Revisions");
  });
});
