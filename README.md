# Fletcher Code Review Bot

[![CI](https://github.com/shahparshva72/fletcher-code-review-bot/actions/workflows/ci.yml/badge.svg)](https://github.com/shahparshva72/fletcher-code-review-bot/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Built with oxc](https://img.shields.io/badge/linted%20%26%20formatted-oxc-blueviolet)](https://oxc.rs)

> _"There are no two words in the English language more harmful than 'good job'."_

A CodeRabbit-style GitHub App that automatically reviews TypeScript pull requests in the brutal, exacting persona of **Terence Fletcher** from _Whiplash_. It reads the PR diff, detects the kind of codebase it's looking at, runs the six-pass Fletcher review protocol through an LLM, and posts severity-tagged inline comments plus a verdict — all driven by the persona defined in [`.agents/skills/fletcher-ts-review/SKILL.md`](.agents/skills/fletcher-ts-review/SKILL.md).

Provider-agnostic: powered by the [Vercel AI SDK](https://sdk.vercel.ai), so you can run it on Anthropic Claude, OpenAI GPT, or Google Gemini by changing two env vars.

## How it works

```
PR opened/synchronized
  → webhook → Probot app
  → fetch + parse diff (TS/TSX/JS/JSX only)
  → detect context (frontend | backend | full-stack | library | CLI)
  → LLM review (SKILL.md as system prompt, structured findings via Zod)
  → post a single PR review: inline comments + Fletcher verdict
```

See the modules under [`src/`](src):

| Module                   | Responsibility                                                               |
| ------------------------ | ---------------------------------------------------------------------------- |
| `src/review/skill.ts`    | Loads `SKILL.md`, strips frontmatter, exposes the persona as a system prompt |
| `src/github/diff.ts`     | Fetches and parses the PR diff, maps hunks to commentable lines              |
| `src/context/detect.ts`  | Detects codebase type to shift review emphasis                               |
| `src/review/schema.ts`   | Zod schema for structured findings, verdict, "one thing you did right"       |
| `src/review/reviewer.ts` | Provider-agnostic `generateObject` call with chunking                        |
| `src/github/comments.ts` | Posts the PR review; replaces the prior bot review on re-sync                |
| `src/config.ts`          | Env config + per-repo `.fletcher.yml`                                        |

## Setup

### 1. Install

```bash
pnpm install
cp .env.example .env
```

### 2. Create the GitHub App

The fastest path is Probot's manifest flow. Start the server in dev mode:

```bash
pnpm dev
```

Open `http://localhost:3000/probot` (or `/` — it redirects), click **Register GitHub App**, and Probot uses [`app.yml`](app.yml) to create the App with the right permissions (`contents:read`, `pull_requests:write`) and events (`pull_request`, `pull_request_review_comment`). It writes `APP_ID`, `PRIVATE_KEY`, `WEBHOOK_SECRET`, and `WEBHOOK_PROXY_URL` into your `.env` automatically.

GitHub **cannot** use `localhost` as a webhook URL. On startup, Probot uses [smee.io](https://smee.io) to create a public proxy URL and forwards webhooks to your machine. If registration fails with _"Hook url is not supported because it isn't reachable over the public Internet"_, restart `pnpm dev` and check the terminal for a smee URL — or create a channel at [smee.io/new](https://smee.io/new), set `WEBHOOK_PROXY_URL` in `.env`, then retry.

Alternatively, create the App manually in GitHub settings and fill in the credentials in `.env`.

### 3. Configure the LLM

In `.env`:

```ini
LLM_PROVIDER=anthropic          # or openai | gemini
LLM_MODEL=claude-sonnet-4-5     # or gpt-4.1, gemini-2.5-pro, etc.
ANTHROPIC_API_KEY=sk-ant-...    # or OPENAI_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY
```

### 4. Run

```bash
pnpm dev      # watch mode with tsx
# or
pnpm build && pnpm start
```

Install the App on a repository, open a PR, and Fletcher will get to work.

## Configuration

### Environment variables

| Variable                       | Required              | Default     | Description                                          |
| ------------------------------ | --------------------- | ----------- | ---------------------------------------------------- |
| `APP_ID`                       | yes                   | —           | GitHub App ID                                        |
| `PRIVATE_KEY`                  | yes\*                 | —           | GitHub App private key (PEM; `\n` for newlines)      |
| `PRIVATE_KEY_PATH`             | yes\*                 | —           | Path to a `.pem` file (alternative to `PRIVATE_KEY`) |
| `WEBHOOK_SECRET`               | yes                   | —           | Webhook signature secret                             |
| `WEBHOOK_PROXY_URL`            | local only            | —           | smee.io URL for local webhook forwarding             |
| `LLM_PROVIDER`                 | no                    | `anthropic` | `anthropic` \| `openai` \| `gemini`                  |
| `LLM_MODEL`                    | yes                   | —           | Model id for the chosen provider                     |
| `ANTHROPIC_API_KEY`            | if provider=anthropic | —           | Anthropic key                                        |
| `OPENAI_API_KEY`               | if provider=openai    | —           | OpenAI key                                           |
| `GOOGLE_GENERATIVE_AI_API_KEY` | if provider=gemini    | —           | Google Gemini key                                    |
| `PORT`                         | no                    | `3000`      | HTTP port                                            |
| `LOG_LEVEL`                    | no                    | `info`      | `fatal`\|`error`\|`warn`\|`info`\|`debug`\|`trace`   |

\*Provide either `PRIVATE_KEY` or `PRIVATE_KEY_PATH`.

### Per-repo configuration

Drop a `.fletcher.yml` at the root of any repo the App is installed on:

| Key        | Default                                      | Description                                               |
| ---------- | -------------------------------------------- | --------------------------------------------------------- |
| `enabled`  | `true`                                       | Master switch for the repo                                |
| `include`  | `**/*.{ts,tsx,js,jsx,mts,cts}`               | Glob(s) of files to review                                |
| `exclude`  | `**/*.d.ts`, `node_modules/**`, `dist/**`, … | Glob(s) to skip                                           |
| `maxFiles` | `40`                                         | Skip review above this many changed files (hard cap: 100) |

```yaml
enabled: true
include:
  - "**/*.ts"
  - "**/*.tsx"
exclude:
  - "**/*.test.ts"
  - "dist/**"
maxFiles: 40 # skip enormous PRs (cannot exceed 100)
```

Fork PRs load `.fletcher.yml` from the **base branch** so untrusted contributors cannot disable the bot or inflate limits via head-branch config. Same-repo PRs may honor head-branch config for testing changes before merge.

## Deployment

For production, the bot needs a publicly reachable HTTPS URL for its webhook (no smee). Set the GitHub App's **Webhook URL** to `https://your-host/api/github/webhooks`.

### Google Cloud Run (recommended)

This repo includes scripts for a one-time GCP setup and deploy via the gcloud CLI.

**Prerequisites:** [Google Cloud SDK](https://cloud.google.com/sdk/docs/install), a GCP project, and billing enabled.

```bash
# 1. Log in and pick project/account
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
# Optional: named config for multiple accounts
# gcloud config configurations create fletcher && gcloud config configurations activate fletcher

# 2. Copy env vars from local dev (APP_ID, WEBHOOK_SECRET, PRIVATE_KEY, LLM keys)
cp .env.example .env   # if needed — fill in real values

# 3. One-time setup: enable APIs, Artifact Registry, Secret Manager secrets + IAM
./scripts/gcloud-setup.sh

# 4. Deploy (builds from Dockerfile, mounts secrets, prints webhook URL)
./scripts/gcloud-deploy.sh
```

After deploy, open your GitHub App settings and set:

```text
Webhook URL: https://<cloud-run-url>/api/github/webhooks
```

`WEBHOOK_SECRET` in Secret Manager must match the GitHub App webhook secret. Do **not** set `WEBHOOK_PROXY_URL` in production.

**Useful overrides** (optional env vars for the scripts):

| Variable            | Default               | Description                                         |
| ------------------- | --------------------- | --------------------------------------------------- |
| `GCP_PROJECT_ID`    | active gcloud project | Target GCP project                                  |
| `GCP_REGION`        | `us-central1`         | Cloud Run region                                    |
| `GCP_SERVICE_NAME`  | `fletcher-bot`        | Cloud Run service name                              |
| `GCP_TIMEOUT`       | `900`                 | Request timeout (seconds) for long LLM reviews      |
| `GCP_MIN_INSTANCES` | `1`                   | Keep one instance warm (avoids webhook cold starts) |
| `GCP_MEMORY`        | `512Mi`               | Container memory                                    |

**CI deploy via Cloud Build** (after `./scripts/gcloud-setup.sh`):

```bash
gcloud builds submit --config cloudbuild.yaml \
  --substitutions=_APP_ID=YOUR_GITHUB_APP_ID,_LLM_PROVIDER=gemini,_LLM_MODEL=gemini-2.5-flash
```

`_LLM_PROVIDER` selects the Secret Manager key (`anthropic` | `openai` | `gemini`), same as `gcloud-deploy.sh`.

**Logs and verify:**

```bash
gcloud run services logs read fletcher-bot --region us-central1
# GitHub App → Recent Deliveries → expect 200 from /api/github/webhooks
```

### Docker

```bash
docker build -t fletcher-bot .
docker run -p 8080:8080 --env-file .env -e PORT=8080 fletcher-bot
```

### Other platforms

Any Node host works (Railway, Render, Fly.io, a VM, etc.). Set the environment variables from the table above as secrets, expose the port, and point the GitHub App webhook at the deployed URL. `WEBHOOK_PROXY_URL` is **not** needed in production.

## Development

```bash
pnpm dev          # run with hot reload (tsx watch)
pnpm check        # fmt:check + lint + typecheck + test (what CI runs)
pnpm fmt          # format with oxfmt
pnpm lint         # lint with oxlint
pnpm test         # run the Vitest suite
pnpm test:coverage
```

Tooling: [oxlint](https://oxc.rs) + [oxfmt](https://oxc.rs) for lint/format, [Vitest](https://vitest.dev) for tests, all enforced in CI. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Persona

The entire review voice and protocol live in [`.agents/skills/fletcher-ts-review/SKILL.md`](.agents/skills/fletcher-ts-review/SKILL.md). Edit that file to tune Fletcher — it is the single source of truth for the system prompt; no code changes required.

## Roadmap

See the plan for future scope: repo-wide RAG indexing for true codebase context, agentic file reading, learned team conventions, persistent memory across PRs, conversational replies to review comments, and CI gating on `CRITICAL` findings.

## Cost

Each PR review sends the changed diff (chunked) to your LLM provider and pays per token. Large PRs cost more; `maxFiles` caps the worst case. A fast, inexpensive model (e.g. `gemini-2.5-flash` or `claude-haiku`) is recommended for everyday use.

## License

[MIT](LICENSE) © Parshva Shah
