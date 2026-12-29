export const ANALYSIS_LANGUAGES = [
  "javascript",
  "typescript",
  "python",
  "java",
  "c",
  "cpp",
  "html",
  "css",
] as const;

export type AnalysisLanguage = (typeof ANALYSIS_LANGUAGES)[number];

export type NormalizedSeverity = "error" | "warning" | "info";

export type EngineStatus = "full" | "basic" | "unavailable";

export type AnalysisStatus =
  | "pending"
  | "analyzing"
  | "completed"
  | "partial"
  | "unsupported"
  | "failed";

export type LanguageSource = "user" | "extension" | "content_heuristic";

export type SubmissionMethod = "paste" | "upload";

export type FindingCategory =
  | "syntax"
  | "security"
  | "bug"
  | "maintainability"
  | "accessibility"
  | "performance"
  | "style";

export interface StaticAnalysisFinding {
  id: string;
  severity: NormalizedSeverity;
  category: FindingCategory;
  ruleId: string;
  message: string;
  explanation: string;
  suggestedFix?: string;
  fileName: string;
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
}

export interface StaticAnalysisSummary {
  totalIssues: number;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  qualityScore: number;
  summaryText: string;
}

export interface AnalyzerMetadata {
  engineName: string;
  engineVersion: string;
  engineStatus: EngineStatus;
  limitationNotice?: string;
}

export interface RawAnalyzerOutput {
  metadata: AnalyzerMetadata;
  findings: Omit<StaticAnalysisFinding, "id" | "fileName">[];
}

export interface LanguageAnalyzer {
  readonly language: AnalysisLanguage;
  analyze(input: {
    code: string;
    fileName: string;
    language: AnalysisLanguage;
  }): Promise<RawAnalyzerOutput> | RawAnalyzerOutput;
}

export interface StaticAnalysisResult {
  language: AnalysisLanguage;
  languageSource: LanguageSource;
  languageMismatchWarning?: string;
  fileName: string;
  lineCount: number;
  fileSizeBytes: number;
  contentSha256: string;
  analysisStatus: AnalysisStatus;
  metadata: AnalyzerMetadata;
  summary: StaticAnalysisSummary;
  findings: StaticAnalysisFinding[];
  durationMs: number;
}

export interface PersistedAIReviewSummary {
  id: string;
  status: "pending" | "completed" | "failed" | "unavailable" | "skipped";
  focus: "balanced" | "security" | "performance" | "maintainability";
  provider: string | null;
  model: string | null;
  qualityScore: number | null;
  findingCount: number;
  reviewedAt: string | null;
}

export interface PersistedAIFinding {
  id: string;
  source: "ai";
  severity: NormalizedSeverity;
  confidence: "high" | "medium" | "low";
  category: FindingCategory;
  title: string;
  explanation: string;
  suggestedFix?: string;
  suggestedCode?: string;
  fileName: string;
  line: number;
  endLine?: number;
}

export interface PersistedAIReviewDetail extends PersistedAIReviewSummary {
  summary: string | null;
  findings: PersistedAIFinding[];
  deduplicatedCount: number;
  truncated: boolean;
  redactedSecretCount: number;
  inputTokens: number | null;
  outputTokens: number | null;
  durationMs: number | null;
  errorCode: string | null;
  consentGrantedAt: string | null;
  consentVersion: string | null;
}

export interface PersistedSubmissionSummary {
  id: string;
  fileName: string;
  detectedLanguage: AnalysisLanguage;
  submissionMethod: SubmissionMethod;
  analysisStatus: AnalysisStatus;
  analyzerEngine: string;
  engineStatus: EngineStatus;
  qualityScore: number | null;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  lineCount: number;
  fileSizeBytes: number;
  summary: string | null;
  createdAt: string;
  analyzedAt: string | null;
  aiReview?: PersistedAIReviewSummary | null;
}

export interface PersistedSubmissionDetail extends PersistedSubmissionSummary {
  sourceCode: string;
  declaredLanguage: AnalysisLanguage | null;
  languageSource: LanguageSource;
  analysisDurationMs: number | null;
  findings: StaticAnalysisFinding[];
  aiReviewDetail?: PersistedAIReviewDetail | null;
}

export interface LanguageDescriptor {
  id: AnalysisLanguage;
  label: string;
  shortLabel: string;
  monacoId: string;
  defaultExtension: string;
  extensions: readonly string[];
  tabSize: number;
  sampleFileName: string;
  sampleCode: string;
}

export const LANGUAGE_DESCRIPTORS: Record<AnalysisLanguage, LanguageDescriptor> = {
  javascript: {
    id: "javascript",
    label: "JavaScript",
    shortLabel: "JS",
    monacoId: "javascript",
    defaultExtension: ".js",
    extensions: [".js", ".jsx", ".mjs", ".cjs"],
    tabSize: 2,
    sampleFileName: "authMiddleware.js",
    sampleCode: `const JWT_SECRET = process.env.JWT_SECRET || "dev-fallback-secret";

export function verifyToken(req, res, next) {
  var token = req.headers.authorization;
  if (token == null) {
    return res.status(401).json({ error: "Missing token" });
  }
  const decoded = eval("(" + token + ")");
  console.log("User email:", decoded.email);
  return next();
}
`,
  },
  typescript: {
    id: "typescript",
    label: "TypeScript",
    shortLabel: "TS",
    monacoId: "typescript",
    defaultExtension: ".ts",
    extensions: [".ts", ".tsx", ".mts", ".cts"],
    tabSize: 2,
    sampleFileName: "sessionService.ts",
    sampleCode: `interface SessionPayload {
  userId: string;
  role: string;
}

export function renderBanner(target: HTMLElement, userInput: any): SessionPayload {
  // @ts-ignore bypassing check
  target.innerHTML = userInput.html;
  const apiKey = "sk_live_hardcoded_example_value_12345";
  console.log("Loaded token", apiKey);
  return { userId: userInput.id, role: "member" };
}
`,
  },
  python: {
    id: "python",
    label: "Python",
    shortLabel: "PY",
    monacoId: "python",
    defaultExtension: ".py",
    extensions: [".py"],
    tabSize: 4,
    sampleFileName: "order_queries.py",
    sampleCode: `import sqlite3
import subprocess

def fetch_orders(db_path: str, user_email: str, cache=[]):
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    query = f"SELECT id, total FROM orders WHERE email = '{user_email}'"
    cursor.execute(query)
    try:
        subprocess.run(f"echo {user_email}", shell=True)
    except:
        pass
    return cursor.fetchall()
`,
  },
  java: {
    id: "java",
    label: "Java",
    shortLabel: "JAVA",
    monacoId: "java",
    defaultExtension: ".java",
    extensions: [".java"],
    tabSize: 4,
    sampleFileName: "UserRepository.java",
    sampleCode: `import java.sql.Connection;
import java.sql.Statement;

public class UserRepository {
    private static final String DB_PASSWORD = "hardcoded_password_123";

    public void findUser(Connection conn, String email) {
        try {
            Statement stmt = conn.createStatement();
            stmt.executeQuery("SELECT * FROM users WHERE email = '" + email + "'");
            if (email == "admin@codenexa.dev") {
                System.out.println("Admin login");
            }
        } catch (Exception e) {
        }
    }
}
`,
  },
  c: {
    id: "c",
    label: "C",
    shortLabel: "C",
    monacoId: "c",
    defaultExtension: ".c",
    extensions: [".c", ".h"],
    tabSize: 4,
    sampleFileName: "buffer_parser.c",
    sampleCode: `#include <stdio.h>
#include <string.h>
#include <stdlib.h>

void parse_header(const char *input) {
    char buf[64];
    strcpy(buf, input);
    printf(buf);
    char *copy = (char *)malloc(128);
    strcpy(copy, buf);
}
`,
  },
  cpp: {
    id: "cpp",
    label: "C++",
    shortLabel: "C++",
    monacoId: "cpp",
    defaultExtension: ".cpp",
    extensions: [".cpp", ".cc", ".cxx", ".hpp", ".hh", ".hxx"],
    tabSize: 4,
    sampleFileName: "command_runner.cpp",
    sampleCode: `#include <iostream>
#include <cstring>
#include <cstdlib>

void runTask(const char* userArg) {
    char cmd[128];
    sprintf(cmd, "process --input %s", userArg);
    system(cmd);
    int* data = new int[32];
    std::cout << data[0] << std::endl;
}
`,
  },
  html: {
    id: "html",
    label: "HTML",
    shortLabel: "HTML",
    monacoId: "html",
    defaultExtension: ".html",
    extensions: [".html", ".htm"],
    tabSize: 2,
    sampleFileName: "profile_card.html",
    sampleCode: `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
  </head>
  <body>
    <div id="user-card">
      <img src="/avatar.png" />
      <a href="https://docs.codenexa.dev" target="_blank">Read docs</a>
      <button onclick="alert('clicked')">Inspect</button>
    </div>
    <div id="user-card">Duplicate block</span>
  </body>
</html>
`,
  },
  css: {
    id: "css",
    label: "CSS",
    shortLabel: "CSS",
    monacoId: "css",
    defaultExtension: ".css",
    extensions: [".css"],
    tabSize: 2,
    sampleFileName: "dashboard.css",
    sampleCode: `@import url("https://fonts.example.com/custom.css");

.card-header {
  color: #f5f5f5;
  padding: 16px !important;
  color: #a0a5a1;
  background-color: #12345;
}

.empty-rule {
}
`,
  },
};
