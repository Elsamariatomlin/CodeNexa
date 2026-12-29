import { GoogleGenAI } from "@google/genai";
import {
  AIProviderRequest,
  AIProviderResponse,
  AIReviewProvider,
} from "@/lib/ai/types";
import { AIProviderError } from "@/lib/ai/provider";
import { getAIReviewConfig } from "@/lib/ai/config";

export interface GeminiInteractionResult {
  output_text?: string | null;
  usage?: {
    total_input_tokens?: number | null;
    total_output_tokens?: number | null;
  } | null;
}

export interface GeminiInteractionClient {
  interactions: {
    create(
      params: Record<string, unknown>,
      options?: { signal?: AbortSignal }
    ): Promise<GeminiInteractionResult>;
  };
}

export interface GeminiProviderOptions {
  apiKey?: string | null;
  model?: string | null;
  retryDelayMs?: number;
  clientFactory?: (apiKey: string) => GeminiInteractionClient;
}

const DEFAULT_RETRY_DELAY_MS = 800;
const TRANSIENT_HTTP_STATUSES = new Set([429, 503]);

function extractHttpStatus(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const candidate = err as {
    status?: unknown;
    statusCode?: unknown;
    response?: { status?: unknown };
  };
  const raw =
    typeof candidate.status === "number"
      ? candidate.status
      : typeof candidate.statusCode === "number"
      ? candidate.statusCode
      : typeof candidate.response?.status === "number"
      ? candidate.response.status
      : null;
  if (raw !== null && Number.isFinite(raw)) return raw;

  const msg = err instanceof Error ? err.message : "";
  if (/\b429\b|resource[_ ]exhausted|rate[_ ]limit/i.test(msg)) return 429;
  if (/\b503\b|unavailable|overloaded/i.test(msg)) return 503;
  if (/\b401\b|\b403\b|api[_ ]key/i.test(msg)) return 401;
  if (/\b400\b|invalid[_ ]argument/i.test(msg)) return 400;
  return null;
}

function isAbortLike(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (!err || typeof err !== "object") return false;
  const name = (err as { name?: string }).name ?? "";
  return name === "AbortError" || name === "TimeoutError";
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("AI_TIMEOUT"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("AI_TIMEOUT"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function defaultClientFactory(apiKey: string): GeminiInteractionClient {
  const client = new GoogleGenAI({ apiKey });
  return {
    interactions: {
      create: (params, options) =>
        client.interactions.create(
          params as unknown as Parameters<typeof client.interactions.create>[0],
          options
        ) as unknown as Promise<GeminiInteractionResult>,
    },
  };
}

/**
 * Official Google Gemini adapter using the @google/genai Interactions API.
 * - Uses configurable AI_REVIEW_MODEL (never assumes a specific model is enabled).
 * - Sets store: false so submitted source code is not retained in interaction history.
 * - Requests strict JSON Schema structured output.
 * - Retries at most once on transient 429/503 responses with AbortSignal-aware backoff.
 * - Never leaks API keys or raw upstream stack traces in thrown errors.
 */
export function createGeminiAIProvider(
  options: GeminiProviderOptions = {}
): AIReviewProvider {
  const envConfig = getAIReviewConfig();
  const apiKey =
    options.apiKey !== undefined
      ? (options.apiKey ?? "").trim()
      : (process.env.GEMINI_API_KEY ?? "").trim();
  const model =
    options.model !== undefined
      ? (options.model ?? "").trim() || null
      : envConfig.model;
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const clientFactory = options.clientFactory ?? defaultClientFactory;

  let cachedClient: GeminiInteractionClient | null = null;
  const getClient = () => {
    if (!cachedClient) {
      cachedClient = clientFactory(apiKey);
    }
    return cachedClient;
  };

  return {
    name: "gemini",
    model: model ?? "",
    isConfigured: () => Boolean(apiKey && model),

    async review(
      request: AIProviderRequest,
      signal?: AbortSignal
    ): Promise<AIProviderResponse> {
      if (!apiKey || !model) {
        throw new AIProviderError(
          "AI_NOT_CONFIGURED",
          "Gemini provider is missing GEMINI_API_KEY or AI_REVIEW_MODEL.",
          503,
          false
        );
      }

      const payload: Record<string, unknown> = {
        model,
        input: request.userPrompt,
        system_instruction: request.systemInstruction,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: request.responseSchema,
        },
        generation_config: {
          thinking_level: "low",
        },
      };

      const maxAttempts = 2; // Initial attempt + at most 1 retry on transient 429/503

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const response = await getClient().interactions.create(
            payload,
            signal ? { signal } : undefined
          );

          const rawText =
            typeof response?.output_text === "string"
              ? response.output_text
              : "";

          if (!rawText.trim()) {
            throw new AIProviderError(
              "AI_INVALID_RESPONSE",
              "Gemini returned an empty response.",
              502,
              false
            );
          }

          return {
            rawOutput: rawText,
            provider: "gemini",
            model,
            inputTokens:
              typeof response?.usage?.total_input_tokens === "number"
                ? response.usage.total_input_tokens
                : null,
            outputTokens:
              typeof response?.usage?.total_output_tokens === "number"
                ? response.usage.total_output_tokens
                : null,
          };
        } catch (err) {
          if (err instanceof AIProviderError) {
            throw err;
          }

          if (isAbortLike(err, signal)) {
            throw new AIProviderError(
              "AI_TIMEOUT",
              "AI review request timed out before completing.",
              504,
              true
            );
          }

          const httpStatus = extractHttpStatus(err);
          const isTransient =
            httpStatus !== null && TRANSIENT_HTTP_STATUSES.has(httpStatus);

          if (isTransient && attempt < maxAttempts) {
            await sleepWithAbort(retryDelayMs, signal);
            continue;
          }

          if (httpStatus === 429) {
            throw new AIProviderError(
              "AI_RATE_LIMITED",
              "The AI provider is temporarily rate-limited. Please retry shortly.",
              429,
              true
            );
          }

          if (httpStatus === 503) {
            throw new AIProviderError(
              "AI_PROVIDER_ERROR",
              "The AI provider is temporarily unavailable. Static analysis results remain available.",
              503,
              true
            );
          }

          if (httpStatus === 401 || httpStatus === 403) {
            throw new AIProviderError(
              "AI_NOT_CONFIGURED",
              "Gemini API credentials or model access could not be verified on the server.",
              503,
              false
            );
          }

          throw new AIProviderError(
            "AI_PROVIDER_ERROR",
            "The AI provider could not complete this review. Static analysis results remain available.",
            502,
            false
          );
        }
      }

      throw new AIProviderError(
        "AI_PROVIDER_ERROR",
        "The AI provider could not complete this review.",
        502,
        false
      );
    },
  };
}
