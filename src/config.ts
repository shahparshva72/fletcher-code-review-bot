import { readFileSync } from "node:fs";
import { load as parseYaml } from "js-yaml";
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const LlmProviderSchema = z.enum(["anthropic", "openai", "gemini"]);
export type LlmProvider = z.infer<typeof LlmProviderSchema>;

const LogLevelSchema = z.enum(["fatal", "error", "warn", "info", "debug", "trace"]);

export const EnvSchema = z
  .object({
    APP_ID: z.coerce.number().int().positive(),
    WEBHOOK_SECRET: z.string().min(1),
    PRIVATE_KEY: z.string().min(1).optional(),
    PRIVATE_KEY_PATH: z.string().min(1).optional(),
    LLM_PROVIDER: z.string().toLowerCase().pipe(LlmProviderSchema).default("anthropic"),
    LLM_MODEL: z.string().trim().min(1),
    ANTHROPIC_API_KEY: z.string().min(1).optional().nullable(),
    OPENAI_API_KEY: z.string().min(1).optional().nullable(),
    GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1).optional().nullable(),
    PORT: z.coerce.number().int().positive().default(3000),
    LOG_LEVEL: z.string().toLowerCase().pipe(LogLevelSchema).default("info"),
  })
  .refine((env) => env.PRIVATE_KEY ?? env.PRIVATE_KEY_PATH, {
    message: "PRIVATE_KEY or PRIVATE_KEY_PATH is required.",
    path: ["PRIVATE_KEY"],
  })
  .refine((env) => env.LLM_PROVIDER !== "anthropic" || Boolean(env.ANTHROPIC_API_KEY), {
    message: "ANTHROPIC_API_KEY is required when LLM_PROVIDER=anthropic.",
    path: ["ANTHROPIC_API_KEY"],
  })
  .refine((env) => env.LLM_PROVIDER !== "openai" || Boolean(env.OPENAI_API_KEY), {
    message: "OPENAI_API_KEY is required when LLM_PROVIDER=openai.",
    path: ["OPENAI_API_KEY"],
  })
  .refine((env) => env.LLM_PROVIDER !== "gemini" || Boolean(env.GOOGLE_GENERATIVE_AI_API_KEY), {
    message: "GOOGLE_GENERATIVE_AI_API_KEY is required when LLM_PROVIDER=gemini.",
    path: ["GOOGLE_GENERATIVE_AI_API_KEY"],
  })
  .transform((env) => ({
    github: {
      appId: env.APP_ID,
      webhookSecret: env.WEBHOOK_SECRET,
      privateKey: env.PRIVATE_KEY ?? readFileSync(env.PRIVATE_KEY_PATH!, "utf8"),
    },
    llm: {
      provider: env.LLM_PROVIDER,
      model: env.LLM_MODEL,
    },
    server: {
      port: env.PORT,
      logLevel: env.LOG_LEVEL,
    },
  }));

export type AppEnv = z.infer<typeof EnvSchema>;
export type EnvConfig = AppEnv["llm"];

/** True once real GitHub App credentials are in .env (not bootstrap placeholders). */
export function isGithubAppConfigured(): boolean {
  const appId = process.env.APP_ID?.trim();
  const privateKey = process.env.PRIVATE_KEY?.trim();
  const privateKeyPath = process.env.PRIVATE_KEY_PATH?.trim();

  if (!appId) return false;
  if (privateKey === "placeholder") return false;
  if (!privateKey && !privateKeyPath) return false;

  return true;
}

export function parseEnv(): AppEnv {
  return EnvSchema.parse(process.env);
}

export function readEnvConfig(): EnvConfig {
  return parseEnv().llm;
}

/** Hard ceiling for per-repo `maxFiles`; YAML cannot exceed this. */
export const MAX_MAX_FILES = 100;

const RepoConfigSchema = z.object({
  enabled: z.boolean().default(true),
  include: z
    .array(z.string().min(1))
    .default(["**/*.ts", "**/*.tsx", "**/*.js", "**/*.jsx", "**/*.mts", "**/*.cts"]),
  exclude: z
    .array(z.string().min(1))
    .default(["**/*.d.ts", "node_modules/**", "dist/**", "build/**"]),
  maxFiles: z
    .number()
    .int()
    .positive()
    .default(40)
    .transform((value) => Math.min(value, MAX_MAX_FILES)),
});

export type RepoConfig = z.infer<typeof RepoConfigSchema>;
export const DEFAULT_REPO_CONFIG: RepoConfig = RepoConfigSchema.parse({});

export function parseRepoConfig(yamlText: string | undefined): RepoConfig {
  if (!yamlText) return DEFAULT_REPO_CONFIG;

  let parsed: unknown;
  try {
    parsed = parseYaml(yamlText);
  } catch {
    return DEFAULT_REPO_CONFIG;
  }

  const result = RepoConfigSchema.safeParse(parsed);
  return result.success ? result.data : DEFAULT_REPO_CONFIG;
}
