# Repository Guidelines

## Project Structure & Module Organization

This is a pnpm-managed TypeScript GitHub App built on Probot and the Vercel AI SDK. Source files live in `src/`; compiled output goes to `dist/`.

- `src/app.ts` wires Probot webhook behavior.
- `src/server.ts` starts the local/production server.
- `src/config.ts` loads environment and `.fletcher.yml` repository config.
- `src/github/` contains diff parsing, repo config, types, and review comment posting.
- `src/review/` contains prompting, provider calls, schemas, and skill loading.
- `src/context/` detects repository type; `src/util/` holds shared helpers.
- Tests are colocated as `src/**/*.test.ts`; deployment files and scripts live at the repository root and in `scripts/`.

## Build, Test, and Development Commands

Use Node `>=20` and pnpm `10.12.1`.

- `pnpm install` installs dependencies.
- `pnpm dev` runs `src/server.ts` in watch mode with `tsx`.
- `pnpm build` compiles TypeScript to `dist/`.
- `pnpm start` runs the compiled server from `dist/server.js`.
- `pnpm check` runs format check, lint, typecheck, and tests; use this before opening a PR.
- `pnpm test:coverage` runs Vitest with V8 coverage.

## Coding Style & Naming Conventions

This project uses strict TypeScript with NodeNext ESM. Prefer explicit module boundaries, typed inputs/outputs, and Zod schemas for LLM-facing structured data. Keep filenames lowercase and descriptive, such as `repo-config.ts` or `detect.test.ts`.

Formatting is handled by `oxfmt` and linting by `oxlint`. Run `pnpm fmt` to format, `pnpm fmt:check` to verify formatting, `pnpm lint` for lint checks, and `pnpm lint:fix` for automatic lint fixes.

## Testing Guidelines

Vitest is the test framework. Name tests `*.test.ts` and keep them next to the code they cover, for example `src/context/detect.test.ts`. Add focused unit tests for parsing, configuration, schema behavior, and any review logic changes. Run `pnpm test` for the suite and `pnpm test:watch` while iterating.

## Commit & Pull Request Guidelines

Current history uses short imperative commit subjects, for example `Add initial project structure for Fletcher Code Review Bot`. Keep commits focused and describe the change in present tense.

Pull requests should include a clear summary, linked issues, and notes about config or deployment changes. Include screenshots only for GitHub review output or user-visible behavior. Before review, run `pnpm check` and mention any skipped checks with the reason.

## Security & Configuration Tips

Never commit `.env`, private keys, webhook secrets, or provider API keys. For local development, use `.env` and Probot/smee webhook forwarding. In production, set secrets through the deployment platform; do not set `WEBHOOK_PROXY_URL` outside local development.
