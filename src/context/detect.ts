export type CodebaseContext = "frontend" | "backend" | "fullstack" | "library" | "cli";

export interface ContextDetection {
  context: CodebaseContext;
  /** Per-context emphasis injected into the prompt, mirroring SKILL.md. */
  emphasis: string;
}

/** A single file's signal contribution toward each context. */
interface FileSignal {
  path: string;
  content: string;
}

const EMPHASIS: Record<CodebaseContext, string> = {
  frontend:
    "Component architecture, rendering, state management, hooks, and XSS. " +
    "Re-renders, effect dependency arrays, prop drilling, and client-side data handling matter most.",
  backend:
    "API design, data-access patterns, input validation, and injection. " +
    "Fat controllers, anemic services, N+1 queries, auth guards, and SQL/NoSQL injection matter most.",
  fullstack:
    "Client/server boundary discipline, serialization, hydration, and auth. " +
    "Server-only code leaking to the client, non-serializable props across the boundary, and 'use client' band-aids matter most.",
  library:
    "Public API surface, generic constraints, and documentation. " +
    "Unconstrained generics, overly broad exported types, and barrel-file abuse matter most.",
  cli:
    "Error UX, exit codes, and input validation. " +
    "Unvalidated argv, swallowed errors, and unclear failure output matter most.",
};

// Signal patterns evaluated against file paths and contents.
const FRONTEND = [
  /\.(tsx|jsx|vue|svelte)$/i,
  /use(State|Effect|Memo|Callback|Ref|Context)\b/,
  /from\s+["']react["']/,
  /@Component\b/,
  /<\/?[A-Z][A-Za-z0-9]*[\s/>]/, // JSX element usage
];

const BACKEND = [
  /\.(controller|service|middleware|guard|resolver|repository)\.ts$/i,
  /@(Controller|Injectable|Get|Post|Put|Delete|Patch)\b/,
  /\b(express|fastify|@nestjs|knex|prisma|typeorm|mongoose|drizzle)\b/,
  /\b(req|res|next)\s*:/,
  /\.(query|execute|findMany|findOne|aggregate)\(/,
];

const FULLSTACK = [
  /(^|\/)(app|pages)\/.*\/(route|page|layout|loader|action)\.tsx?$/i,
  /["']use (client|server)["']/,
  /getServerSideProps|getStaticProps/,
  /from\s+["'](next|@remix-run|nuxt|astro)/,
];

const LIBRARY = [
  /(^|\/)index\.ts$/i,
  /^export\s+\*/m,
  /<[A-Z]\w*\s+extends\b/, // constrained generics in exported APIs
];

const CLI = [
  /process\.argv/,
  /from\s+["'](commander|yargs|cac|clipanion)["']/,
  /#!\/usr\/bin\/env node/,
  /process\.exit\(/,
];

function score(files: FileSignal[], patterns: RegExp[]): number {
  let total = 0;
  for (const file of files) {
    const haystack = `${file.path}\n${file.content}`;
    for (const pattern of patterns) {
      if (pattern.test(haystack)) total++;
    }
  }
  return total;
}

/**
 * Detect the codebase context from the changed files so the review emphasis
 * shifts as described in SKILL.md. Full-stack wins when both FE and BE signals
 * are strong; otherwise the highest-scoring single context is chosen.
 */
export function detectContext(files: FileSignal[]): ContextDetection {
  const scores = {
    frontend: score(files, FRONTEND),
    backend: score(files, BACKEND),
    fullstack: score(files, FULLSTACK),
    library: score(files, LIBRARY),
    cli: score(files, CLI),
  };

  // Explicit full-stack framework signals, or strong FE+BE mix, imply full-stack.
  const mixedFullStack = scores.frontend > 0 && scores.backend > 0;
  if (scores.fullstack > 0 || mixedFullStack) {
    return { context: "fullstack", emphasis: EMPHASIS.fullstack };
  }

  let best: CodebaseContext = "library";
  let bestScore = -1;
  for (const [ctx, value] of Object.entries(scores) as [CodebaseContext, number][]) {
    if (value > bestScore) {
      best = ctx;
      bestScore = value;
    }
  }

  return { context: best, emphasis: EMPHASIS[best] };
}
