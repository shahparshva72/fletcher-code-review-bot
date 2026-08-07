import type { Finding } from "./schema.js";

/**
 * Deterministic merge-readiness fallback derived from findings.
 * Used when the model omits a usable score (chunk failure, schema retry, etc.)
 * so the PR summary always shows a number.
 *
 * Weights mirror the SKILL.md calibration: one CRITICAL is a merge-blocker,
 * MAJORs pile up fast, MINORs sting, NITPICKs barely register.
 */
const SEVERITY_WEIGHTS: Record<Finding["severity"], number> = {
  CRITICAL: 40,
  MAJOR: 15,
  MINOR: 4,
  NITPICK: 1,
};

export function deriveApprovability(findings: Finding[]): number {
  let score = 100;
  for (const f of findings) {
    score -= SEVERITY_WEIGHTS[f.severity];
  }
  return Math.max(0, Math.min(100, score));
}
