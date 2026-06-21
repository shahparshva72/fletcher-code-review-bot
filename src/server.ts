import { run } from "probot";
import { SmeeClient } from "smee-client";
import { isGithubAppConfigured, parseEnv } from "./config.js";
import { createApp } from "./app.js";

function envForProbot(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  const env = { ...process.env, ...overrides };
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete env[key];
  }
  return env;
}

const probotOptions = { SmeeClient };

async function main(): Promise<void> {
  if (!isGithubAppConfigured()) {
    const isProduction = process.env.NODE_ENV === "production";
    const setupAllowed =
      process.env.FLETCHER_ALLOW_SETUP === "true" || process.env.PROBOT_SETUP === "true";

    if (isProduction && !setupAllowed) {
      console.error(
        "GitHub App credentials are required in production. Set APP_ID and PRIVATE_KEY, " +
          "or set FLETCHER_ALLOW_SETUP=true to run Probot registration mode intentionally.",
      );
      process.exit(1);
    }

    // Probot setup UI: http://localhost:<PORT>/probot (redirect from /).
    // SmeeClient creates a public webhook URL — GitHub rejects localhost hooks.
    await run(async () => {}, {
      ...probotOptions,
      env: envForProbot({
        APP_ID: undefined,
        PRIVATE_KEY: undefined,
        PRIVATE_KEY_PATH: undefined,
      }),
    });
    return;
  }

  const env = parseEnv();
  await run(
    (app) => {
      createApp(env.llm)(app);
    },
    {
      ...probotOptions,
      env: envForProbot({
        APP_ID: String(env.github.appId),
        PRIVATE_KEY: env.github.privateKey,
        WEBHOOK_SECRET: env.github.webhookSecret,
        PORT: String(env.server.port),
        LOG_LEVEL: env.server.logLevel,
      }),
    },
  );
}

main().catch((error) => {
  console.error("Failed to start Fletcher review bot:", error);
  process.exit(1);
});
