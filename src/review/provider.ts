import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import type { EnvConfig } from "../config.js";

/**
 * Resolve a Vercel AI SDK language model from config. This is the only place
 * that knows about concrete providers — everything else stays provider-agnostic.
 * API keys are read from the environment by each provider (ANTHROPIC_API_KEY,
 * OPENAI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY).
 */
export function resolveModel(config: EnvConfig): LanguageModel {
  switch (config.provider) {
    case "anthropic":
      return anthropic(config.model);
    case "openai":
      return openai(config.model);
    case "gemini":
      return google(config.model);
  }
}
