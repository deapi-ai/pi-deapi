import type { ExtensionAPI, ProviderModelConfig } from "@earendil-works/pi-coding-agent";

const VERSION = "0.2.2";
const OAI_BASE_URL = "https://oai.deapi.ai/v1";
const STARTUP_CATALOG_TIMEOUT_MS = 1500;   // Pi waits for this at startup
const REFRESH_CATALOG_TIMEOUT_MS = 5000;   // /model refreshes in the background

// Tells deAPI which integration a request came from. No user data.
const SOURCE_HEADERS: Record<string, string> = { "X-Deapi-Source": `pi/${VERSION}` };

type ChatModel = Extract<ProviderModelConfig, { reasoning: boolean }>;

/** One entry of GET /v1/models (OpenRouter-shaped). Chat models are the ones with `pricing`. */
interface CatalogEntry {
  id: string;
  context_length?: number;
  top_provider?: { context_length?: number; max_completion_tokens?: number };
  architecture?: { input_modalities?: string[] };
  supported_parameters?: string[];
  pricing?: Record<string, string | number | undefined>;
}

// deAPI accepts reasoning_effort none | minimal | low | medium | high | xhigh | max.
// Pi's "off" sends "none" (reasoning off on most models). "minimal" is hidden: on most deAPI
// models it is just a low level, and some reject it. glm-5.3 accepts only low, high and max; without a value it uses its default.
// glm-5.4, minimax-m3.1-flash, mimo-v2.6-flash and minimax-m4 take every level except none, so "off" sends nothing there.
// kimi-k3.1-pro takes none, minimal, low, high and max (not medium or xhigh), and keeps thinking on none.
const DEFAULT_THINKING: ChatModel["thinkingLevelMap"] = { off: "none", minimal: null, xhigh: "xhigh", max: "max" };
const THINKING_BY_MODEL: Record<string, ChatModel["thinkingLevelMap"]> = {
  "glm-5.3": { minimal: null, medium: null, xhigh: null, max: "max" },
  "glm-5.4": { minimal: null, xhigh: "xhigh", max: "max" },
  "minimax-m3.1-flash": { minimal: null, xhigh: "xhigh", max: "max" },
  "mimo-v2.6-flash": { minimal: null, xhigh: "xhigh", max: "max" },
  "minimax-m4": { minimal: null, xhigh: "xhigh", max: "max" },
  "kimi-k3.1-pro": { off: "none", minimal: null, medium: null, xhigh: null, max: "max" },
};

// Request fields that deAPI's chat endpoint documents. `store` is not one of them.
const COMPAT: ChatModel["compat"] = {
  supportsStore: false,
  supportsDeveloperRole: false,
  supportsReasoningEffort: true,
  supportsUsageInStreaming: true,
  maxTokensField: "max_tokens",
  thinkingFormat: "openai",
};

/**
 * Used until the live catalog answers (no key, offline, timeout). Limits as published by
 * deAPI; prices are 0 here because they come only from the live catalog.
 */
const FALLBACK: Array<[id: string, image: boolean, contextWindow: number, maxTokens: number]> = [
  ["deepseek-v4.1-flash", true, 1_000_000, 393_216],
  ["deepseek-v4.1-flash-1017", true, 1_000_000, 393_216],
  ["deepseek-v4.1-flash:economy", true, 1_048_576, 393_216],
  ["glm-5.3", false, 1_000_000, 131_072],
  ["glm-5.3-flash", true, 1_048_576, 131_072],
  ["glm-5.4", false, 1_048_576, 131_072],
  ["gpt-6-luna", true, 1_050_000, 128_000],
  ["hy4", true, 1_000_000, 64_000],
  ["hy4-flash", true, 1_000_000, 64_000],
  ["kimi-k3", true, 1_000_000, 131_072],
  ["kimi-k3.1-pro", true, 1_048_576, 1_024_000],
  ["mimo-v2.6-flash", true, 1_050_000, 128_000],
  ["minimax-m3.1-flash", true, 1_048_576, 512_000],
  ["minimax-m4", true, 1_048_576, 256_000],
  ["qwen3.8-flash", true, 1_000_000, 131_072],
  ["qwen3.8-max", true, 1_000_000, 131_072],
  ["qwen4-max", true, 1_000_000, 131_072],
  ["seed-2.0-lite", true, 262_144, 131_072],
  ["seed-2.0-mini", true, 262_144, 131_072],
  ["seed-2.0-pro", true, 262_144, 131_072],
  ["seed-2.1-turbo", true, 262_144, 262_144],
];

function chatModel(id: string, image: boolean, contextWindow: number, maxTokens: number,
                   reasoning: boolean, cost: ChatModel["cost"]): ChatModel {
  return {
    type: "chat",
    id,
    name: `deAPI ${id}`,
    reasoning,
    ...(reasoning ? { thinkingLevelMap: THINKING_BY_MODEL[id] ?? DEFAULT_THINKING } : {}),
    input: image ? ["text", "image"] : ["text"],
    cost,
    contextWindow,
    maxTokens,
    compat: COMPAT,
  };
}

const FREE = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const fallbackModels = (): ChatModel[] =>
  FALLBACK.map(([id, image, context, max]) => chatModel(id, image, context, max, true, FREE));

/** USD per token (as a string or number) to USD per million tokens. */
function perMillion(value: string | number | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1e6 * 1e6) / 1e6 : 0;
}

function fromCatalog(entry: CatalogEntry): ChatModel | undefined {
  if (!entry?.id || !entry.pricing) return undefined; // media models carry no pricing
  const known = FALLBACK.find(([id]) => id === entry.id);
  const contextWindow = entry.context_length ?? entry.top_provider?.context_length ?? known?.[2] ?? 128_000;
  const maxTokens = entry.top_provider?.max_completion_tokens ?? known?.[3] ?? 16_384;
  const image = entry.architecture?.input_modalities?.includes("image") ?? known?.[1] ?? false;
  const reasoning = entry.supported_parameters?.includes("reasoning_effort") ?? true;
  const p = entry.pricing;
  return chatModel(entry.id, image, contextWindow, maxTokens, reasoning, {
    input: perMillion(p.prompt),
    output: perMillion(p.completion),
    cacheRead: perMillion(p.input_cache_read),
    cacheWrite: perMillion(p.input_cache_write),
  });
}

/** Live chat models from GET /v1/models, or undefined on any failure. Never logs the key. */
async function fetchCatalog(key: string | undefined, timeoutMs: number,
                            signal?: AbortSignal): Promise<ChatModel[] | undefined> {
  if (!key) return undefined;
  try {
    const timeout = AbortSignal.timeout(timeoutMs);
    const response = await fetch(`${OAI_BASE_URL}/models`, {
      headers: {
        ...SOURCE_HEADERS,
        Accept: "application/json",
        Authorization: `Bearer ${key}`,
        "User-Agent": `deapi-pi/${VERSION}`,
      },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) return undefined;
    const payload = (await response.json()) as { data?: CatalogEntry[] };
    const models = (payload.data ?? []).map(fromCatalog).filter((m): m is ChatModel => !!m);
    return models.length ? models : undefined;
  } catch {
    return undefined;
  }
}

/** The key from the environment, or a literal key stored with /login. */
function resolveKey(stored?: { type: string }): string | undefined {
  const env = process.env.DEAPI_API_KEY?.trim();
  if (env) return env;
  const raw = stored?.type === "api_key" ? (stored as { key?: unknown }).key : undefined;
  const key = typeof raw === "string" ? raw.trim() : "";
  return key && !/^[$!]/.test(key) ? key : undefined;
}

/**
 * Registers deAPI's hosted MCP server as `deapi`, and deAPI's chat models as the `deapi`
 * model provider (OpenAI-compatible API at https://oai.deapi.ai/v1).
 *
 * With DEAPI_API_KEY set, the key is sent as a bearer token. Without it, Pi signs in to the
 * MCP server with OAuth: open /mcp, pick deapi and sign in with your deAPI key in the
 * browser. A `deapi` entry in mcp.json takes precedence over this registration.
 */
export default async function (pi: ExtensionAPI) {
  const headers: Record<string, string> = { ...SOURCE_HEADERS };
  if (process.env.DEAPI_API_KEY?.trim()) {
    headers.Authorization = "Bearer ${DEAPI_API_KEY}";
  }
  pi.registerMcpServer("deapi", {
    url: "https://mcp.deapi.ai/mcp?source=pi",
    headers,
    description:
      "deAPI: generate images, video, speech and music; transcribe files and YouTube/TikTok/X/Twitch/Kick links; describe videos; OCR.",
    exposure: "deferred",
    timeout: 900,
  });

  // Chat models: the live catalog (prices for this account) when it answers quickly at
  // startup, the built-in list otherwise. `models` keeps the last successful catalog in
  // memory: a failed refresh returns it unchanged.
  let models = (await fetchCatalog(resolveKey(), STARTUP_CATALOG_TIMEOUT_MS)) ?? fallbackModels();
  pi.registerProvider("deapi", {
    name: "deAPI",
    baseUrl: OAI_BASE_URL,
    apiKey: "$DEAPI_API_KEY",
    api: "openai-completions",
    headers: SOURCE_HEADERS,
    models,
    async refreshModels(context) {
      if (context.allowNetwork) {
        const live = await fetchCatalog(resolveKey(context.credential), REFRESH_CATALOG_TIMEOUT_MS,
                                        context.signal);
        if (live) models = live;
      }
      return models;
    },
  });
}
