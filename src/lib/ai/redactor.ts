import { RedactionResult } from "@/lib/ai/types";

const REDACTED_MARKER = "[REDACTED_SECRET]";

const PLACEHOLDER_VALUE_PATTERN =
  /^(your[-_]|example|placeholder|changeme|change[-_]me|replace[-_]|dummy|mock|test[-_]?value|todo|xxx+|\*{3,}|<[^>]+>|\[REDACTED_SECRET\]|process\.env|os\.environ)/i;

/**
 * Replaces a matched secret block while preserving all newline characters so
 * downstream line numbers remain aligned with the user's editor.
 */
function replacePreservingNewlines(text: string): string {
  if (!text.includes("\n")) return REDACTED_MARKER;
  const lines = text.split("\n");
  return lines
    .map((_line, idx) => (idx === 0 ? REDACTED_MARKER : ""))
    .join("\n");
}

function isAlreadyRedactedOrPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes(REDACTED_MARKER)) return true;
  if (trimmed.length < 6) return true;
  return PLACEHOLDER_VALUE_PATTERN.test(trimmed);
}

interface PatternRule {
  kind: string;
  regex: RegExp;
  replace: (match: string, ...groups: string[]) => {
    replacement: string;
    didRedact: boolean;
  };
}

const SECRET_RULES: readonly PatternRule[] = [
  {
    kind: "private_key_block",
    regex:
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    replace: (match) => ({
      replacement: replacePreservingNewlines(match),
      didRedact: true,
    }),
  },
  {
    kind: "connection_string_credentials",
    regex:
      /\b((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp|amqps):\/\/[^:\s/@'"]+:)([^@\s/'"]+)(@)/gi,
    replace: (_match, prefix, password, suffix) => {
      if (isAlreadyRedactedOrPlaceholder(password)) {
        return { replacement: `${prefix}${password}${suffix}`, didRedact: false };
      }
      return {
        replacement: `${prefix}${REDACTED_MARKER}${suffix}`,
        didRedact: true,
      };
    },
  },
  {
    kind: "http_basic_auth_url",
    regex: /\b(https?:\/\/[^:\s/@'"]+:)([^@\s/'"]+)(@)/gi,
    replace: (_match, prefix, password, suffix) => {
      if (isAlreadyRedactedOrPlaceholder(password)) {
        return { replacement: `${prefix}${password}${suffix}`, didRedact: false };
      }
      return {
        replacement: `${prefix}${REDACTED_MARKER}${suffix}`,
        didRedact: true,
      };
    },
  },
  {
    kind: "anthropic_api_key",
    regex: /\bsk-ant-[0-9A-Za-z_-]{16,}\b/g,
    replace: () => ({ replacement: REDACTED_MARKER, didRedact: true }),
  },
  {
    kind: "slack_token",
    regex: /\bxox[baprs]-[0-9A-Za-z-]{16,}\b/g,
    replace: () => ({ replacement: REDACTED_MARKER, didRedact: true }),
  },
  {
    kind: "sendgrid_api_key",
    regex: /\bSG\.[0-9A-Za-z_-]{16,}\.[0-9A-Za-z_-]{20,}\b/g,
    replace: () => ({ replacement: REDACTED_MARKER, didRedact: true }),
  },
  {
    kind: "npm_token",
    regex: /\bnpm_[0-9A-Za-z]{20,}\b/g,
    replace: () => ({ replacement: REDACTED_MARKER, didRedact: true }),
  },
  {
    kind: "google_oauth_token",
    regex: /\bya29\.[0-9A-Za-z._-]{20,}\b/g,
    replace: () => ({ replacement: REDACTED_MARKER, didRedact: true }),
  },
  {
    kind: "google_api_key",
    regex: /\bAIza[0-9A-Za-z_-]{20,}\b/g,
    replace: () => ({ replacement: REDACTED_MARKER, didRedact: true }),
  },
  {
    kind: "supabase_key",
    regex: /\bsb_(?:secret|publishable)_[0-9A-Za-z_-]{12,}\b/g,
    replace: () => ({ replacement: REDACTED_MARKER, didRedact: true }),
  },
  {
    kind: "aws_access_key",
    regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    replace: () => ({ replacement: REDACTED_MARKER, didRedact: true }),
  },
  {
    kind: "github_token",
    regex: /\b(?:gh[pousr]_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{22,})\b/g,
    replace: () => ({ replacement: REDACTED_MARKER, didRedact: true }),
  },
  {
    kind: "api_secret_token",
    regex: /\bsk(?:_(?:live|test)|-proj)?[-_][0-9A-Za-z_-]{16,}\b/g,
    replace: () => ({ replacement: REDACTED_MARKER, didRedact: true }),
  },
  {
    kind: "jwt_token",
    regex: /\beyJ[0-9A-Za-z_-]{8,}\.eyJ[0-9A-Za-z_-]{8,}\.[0-9A-Za-z_-]{8,}\b/g,
    replace: () => ({ replacement: REDACTED_MARKER, didRedact: true }),
  },
  {
    kind: "bearer_token",
    regex: /(\bBearer\s+)([0-9A-Za-z._~+/-]{20,}=*)/gi,
    replace: (_match, prefix, token) => {
      if (isAlreadyRedactedOrPlaceholder(token)) {
        return { replacement: `${prefix}${token}`, didRedact: false };
      }
      return { replacement: `${prefix}${REDACTED_MARKER}`, didRedact: true };
    },
  },
  {
    kind: "assigned_secret_literal",
    regex:
      /(\b(?:api[_-]?key|secret(?:[_-]?key)?|jwt[_-]?secret|auth[_-]?token|access[_-]?token|refresh[_-]?token|client[_-]?secret|private[_-]?key|db[_-]?pass(?:word)?|password|passwd|pwd)\b\s*[:=]\s*)(["'`])([^"'`\r\n]{8,})(\2)/gi,
    replace: (_match, prefix, quote, value) => {
      if (isAlreadyRedactedOrPlaceholder(value)) {
        return { replacement: `${prefix}${quote}${value}${quote}`, didRedact: false };
      }
      return {
        replacement: `${prefix}${quote}${REDACTED_MARKER}${quote}`,
        didRedact: true,
      };
    },
  },
];

/**
 * Redacts detected credential and secret literals before any source code is
 * transmitted to an external AI provider. Preserves line numbers and reports
 * the count and categories of redacted items for transparent UI disclosure.
 */
export function redactSecrets(sourceCode: string): RedactionResult {
  let redactedCode = sourceCode;
  let redactedCount = 0;
  const kindSet = new Set<string>();

  for (const rule of SECRET_RULES) {
    const flags = rule.regex.flags.includes("g")
      ? rule.regex.flags
      : `${rule.regex.flags}g`;
    const regex = new RegExp(rule.regex.source, flags);

    redactedCode = redactedCode.replace(regex, (fullMatch, ...args) => {
      const stringArgs = args.filter((a): a is string => typeof a === "string");
      const { replacement, didRedact } = rule.replace(fullMatch, ...stringArgs);
      if (didRedact) {
        redactedCount++;
        kindSet.add(rule.kind);
      }
      return replacement;
    });
  }

  return {
    redactedCode,
    redactedCount,
    redactedKinds: Array.from(kindSet),
  };
}
