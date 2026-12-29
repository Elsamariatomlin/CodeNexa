import {
  AIErrorCode,
  AIProviderRequest,
  AIProviderResponse,
  AIReviewProvider,
} from "@/lib/ai/types";

export class AIProviderError extends Error {
  public readonly code: AIErrorCode;
  public readonly httpStatus: number;
  public readonly retryable: boolean;

  constructor(
    code: AIErrorCode,
    message: string,
    httpStatus = 502,
    retryable = false
  ) {
    super(message);
    this.name = "AIProviderError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.retryable = retryable;
  }
}

/**
 * Lightweight mock provider strictly for automated tests and offline demos.
 * Never performs any network call or code execution.
 */
export function createMockAIProvider(options: {
  name?: string;
  model?: string;
  configured?: boolean;
  handler: (
    request: AIProviderRequest,
    signal?: AbortSignal
  ) => Promise<AIProviderResponse> | AIProviderResponse;
}): AIReviewProvider {
  const name = options.name ?? "mock";
  const model = options.model ?? "mock-reviewer-v1";
  const configured = options.configured ?? true;

  return {
    name,
    model,
    isConfigured: () => configured,
    async review(request, signal) {
      if (!configured) {
        throw new AIProviderError(
          "AI_NOT_CONFIGURED",
          "Mock AI provider is marked unconfigured.",
          503,
          false
        );
      }
      return await options.handler(request, signal);
    },
  };
}
