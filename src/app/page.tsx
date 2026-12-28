import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Code2,
  Cpu,
  Gauge,
  Layers,
  Lock,
  ShieldAlert,
  Sparkles,
  Terminal,
  Upload,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { ProductShowcase } from "@/components/landing/ProductShowcase";
import { HeroLiquidStage } from "@/components/landing/HeroLiquidStage";

const coreCapabilities = [
  {
    index: "01",
    icon: Gauge,
    title: "Code quality analysis",
    description:
      "Measure structural health with normalized 0–100 scoring across complexity, control-flow clarity, and defect density before merging.",
    detailLabel: "QUALITY BENCHMARK",
    detailContent: (
      <div className="mt-6 space-y-2 border-t border-[#292D2A] pt-4 font-mono text-[11px]">
        <div className="flex items-center justify-between text-[#A0A5A1]">
          <span>Composite score</span>
          <span className="text-[#C6F52A]">91 / 100</span>
        </div>
        <div className="h-1 w-full bg-[#191D1A]">
          <div className="h-full w-[91%] bg-[#C6F52A]" />
        </div>
      </div>
    ),
  },
  {
    index: "02",
    icon: ShieldAlert,
    title: "Security vulnerability detection",
    description:
      "Catch SQL injection vectors, hardcoded credentials, unvalidated auth headers, and unsafe error leaks at the exact line they occur.",
    detailLabel: "STATIC + PATTERN RULES",
    detailContent: (
      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#292D2A] pt-4 font-mono text-[11px]">
        <span className="inline-flex items-center gap-1.5 border border-[#FF5C5C]/30 bg-[#FF5C5C]/10 px-2 py-0.5 text-[#FF7A7A]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#FF5C5C]" />
          CNX-SEC-001 · SQLi
        </span>
        <span className="inline-flex items-center gap-1.5 border border-[#EAB308]/30 bg-[#EAB308]/10 px-2 py-0.5 text-[#FACC15]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#EAB308]" />
          CNX-SEC-004 · Secret
        </span>
      </div>
    ),
  },
  {
    index: "03",
    icon: Sparkles,
    title: "AI-powered suggestions",
    description:
      "Go beyond cryptic linter codes with concise root-cause explanations and ready-to-apply line patches anchored to your source context.",
    detailLabel: "CONTEXTUAL PATCH",
    detailContent: (
      <div className="mt-6 space-y-1 border-t border-[#292D2A] pt-4 font-mono text-[11px]">
        <p className="truncate text-[#FF7A7A]">
          - cursor.execute(f&quot;... WHERE email = &apos;&#123;email&#125;&apos;&quot;)
        </p>
        <p className="truncate text-[#C6F52A]">
          + cursor.execute(&quot;... WHERE email = ?&quot;, (email,))
        </p>
      </div>
    ),
  },
  {
    index: "04",
    icon: Layers,
    title: "Maintainability analysis",
    description:
      "Spot leaking resource handles, deep nesting, brittle error boundaries, and recurring anti-patterns across review history.",
    detailLabel: "HEALTH SIGNALS",
    detailContent: (
      <div className="mt-6 flex items-center justify-between border-t border-[#292D2A] pt-4 font-mono text-[11px] text-[#A0A5A1]">
        <span>Cyclomatic depth: 3</span>
        <span className="text-[#F5F5F5]">0 unclosed handles</span>
      </div>
    ),
  },
];

const workflowSteps = [
  {
    step: "01",
    icon: Upload,
    title: "Submit code",
    command: "editor.paste() · file.upload(.js, .py)",
    description:
      "Paste source code directly into the Monaco workspace or drop in JavaScript and Python files with instant client-side language detection.",
  },
  {
    step: "02",
    icon: Cpu,
    title: "Analyse code",
    command: "ast.inspect() → rules.scan() → ai.synthesize()",
    description:
      "CodeNexa evaluates syntax structure, security signatures, and maintainability heuristics, then synthesizes prioritized findings.",
  },
  {
    step: "03",
    icon: Terminal,
    title: "Receive actionable feedback",
    command: "report.score · diff.suggest · history.save()",
    description:
      "Inspect severity-tagged issues line by line, apply verified fix suggestions, and track quality improvements across review history.",
  },
];

const docsHighlights = [
  {
    icon: Code2,
    label: "Supported Languages",
    title: "JavaScript & Python",
    description:
      "Syntax-aware editor support for .js, .jsx, .mjs, .cjs, and .py files with extensible rule pipelines.",
    href: "/dashboard/review",
    cta: "Open editor",
  },
  {
    icon: Lock,
    label: "Security Architecture",
    title: "Row-Level Isolated Data",
    description:
      "Authenticated sessions powered by Supabase Auth with strict PostgreSQL Row Level Security across profiles, projects, and reviews.",
    href: "/signup",
    cta: "Create workspace",
  },
  {
    icon: Gauge,
    label: "Review Telemetry",
    title: "Audit Trail & Analytics",
    description:
      "Search historical reviews, inspect diagnostic severity trends, and measure code quality scores over time.",
    href: "/dashboard/history",
    cta: "View history",
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#080A09] text-[#F5F5F5] selection:bg-[#C6F52A] selection:text-[#080A09]">
      <Navbar />

      <main className="flex-1">
        {/* Hero Section — Left-Aligned Editorial Composition + ProductShowcase */}
        <section className="relative">
          <HeroLiquidStage>
            <div className="mx-auto max-w-6xl px-5 pt-20 pb-14 sm:px-6 sm:pt-28 sm:pb-18 lg:px-8 lg:pt-32">
              <div className="max-w-3xl animate-cn-fade-in">
                <div className="inline-flex items-center gap-2.5 font-mono text-xs tracking-wide text-[#A0A5A1]">
                  <span className="h-1.5 w-1.5 bg-[#C6F52A]" aria-hidden="true" />
                  <span>AI-Powered Code Review Assistant</span>
                  <span className="text-[#292D2A]" aria-hidden="true">
                    /
                  </span>
                  <span className="text-[#C6F52A]">
                    Write better. Build smarter.
                  </span>
                </div>

                <h1 className="mt-6 text-4xl font-semibold tracking-[-0.035em] text-[#F5F5F5] leading-[1.06] sm:text-5xl lg:text-[64px]">
                  The code review intelligence platform for developers.
                </h1>

                <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#A0A5A1] sm:text-lg">
                  CodeNexa pairs deterministic static analysis with contextual AI
                  diagnostics to expose vulnerabilities, logic defects, and
                  maintainability issues before code ships.
                </p>

                <div className="mt-9 flex flex-wrap items-center gap-3">
                  <Link
                    href="/dashboard/review"
                    className="inline-flex h-10 items-center gap-2 rounded-md bg-[#C6F52A] px-5 text-sm font-semibold text-[#080A09] transition-colors duration-150 hover:bg-[#B8E620] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080A09]"
                  >
                    Start a Code Review
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                  <a
                    href="#product"
                    className="inline-flex h-10 items-center gap-2 rounded-md border border-[#292D2A] bg-transparent px-5 text-sm font-medium text-[#F5F5F5] transition-colors duration-150 hover:border-[#3A403C] hover:bg-[#101412] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A]"
                  >
                    Explore the Platform
                  </a>
                </div>
              </div>
            </div>

            {/* Product Showcase — Full-Width Visual Centrepiece */}
            <div
              id="product"
              className="scroll-mt-20 mx-auto max-w-6xl px-5 pb-24 sm:px-6 sm:pb-30 lg:px-8"
            >
              <ProductShowcase />

              {/* Subtle editorial telemetry caption below workspace */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#292D2A]/70 pt-4 font-mono text-[11px] text-[#6E7470]">
                <span>
                  Interactive preview — switch files or select any highlighted
                  line to inspect diagnostics.
                </span>
                <div className="flex items-center gap-5">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF5C5C]" />
                    Critical
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#EAB308]" />
                    Warning
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#C6F52A]" />
                    AI Suggestion
                  </span>
                </div>
              </div>
            </div>
          </HeroLiquidStage>
        </section>

        {/* Features Section — Hairline Architectural 2x2 Grid */}
        <section
          id="features"
          className="scroll-mt-14 border-t border-[#292D2A] py-22 sm:py-28"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#C6F52A]">
                  01 / Capabilities
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#F5F5F5] sm:text-4xl">
                  Built for signal, not noise.
                </h2>
              </div>
              <div className="lg:col-span-5">
                <p className="text-sm leading-relaxed text-[#A0A5A1] sm:text-base">
                  Every diagnostic is mapped to an exact source line, severity
                  tier, and concrete remediation—eliminating ambiguous feedback
                  during code review.
                </p>
              </div>
            </div>

            <div className="mt-14 grid grid-cols-1 border-t border-l border-[#292D2A] md:grid-cols-2">
              {coreCapabilities.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="group flex flex-col justify-between border-r border-b border-[#292D2A] bg-[#080A09] p-7 transition-colors duration-200 hover:bg-[#0C100E] sm:p-9"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-[#6E7470]">
                          {item.index} · {item.detailLabel}
                        </span>
                        <Icon className="h-4.5 w-4.5 text-[#A0A5A1] transition-colors group-hover:text-[#C6F52A]" />
                      </div>
                      <h3 className="mt-5 text-xl font-semibold tracking-[-0.02em] text-[#F5F5F5]">
                        {item.title}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-[#A0A5A1]">
                        {item.description}
                      </p>
                    </div>
                    {item.detailContent}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works — Distinct 3-Stage Editorial Pipeline */}
        <section
          id="how-it-works"
          className="scroll-mt-14 border-t border-[#292D2A] bg-[#0B0E0C] py-22 sm:py-28"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#C6F52A]">
                02 / Workflow
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#F5F5F5] sm:text-4xl">
                Three steps from source file to clarity.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#A0A5A1] sm:text-base">
                A deterministic review workflow engineered to fit straight into
                how developers write, inspect, and ship code.
              </p>
            </div>

            <div className="mt-14 grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-[#292D2A]">
              {workflowSteps.map((stage, idx) => {
                const Icon = stage.icon;
                return (
                  <div
                    key={stage.step}
                    className={`flex flex-col justify-between ${
                      idx === 0
                        ? "md:pr-9"
                        : idx === 1
                        ? "md:px-9"
                        : "md:pl-9"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between border-b border-[#292D2A] pb-4">
                        <span className="font-mono text-2xl font-semibold tracking-tight text-[#C6F52A]">
                          {stage.step}
                        </span>
                        <Icon className="h-4.5 w-4.5 text-[#6E7470]" />
                      </div>
                      <h3 className="mt-6 text-lg font-semibold tracking-[-0.02em] text-[#F5F5F5]">
                        {stage.title}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-[#A0A5A1]">
                        {stage.description}
                      </p>
                    </div>

                    <div className="mt-7 border-t border-[#292D2A]/80 pt-3.5 font-mono text-[11px] text-[#6E7470]">
                      <span className="text-[#C6F52A]">$</span> {stage.command}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Documentation & Platform Reference Strip */}
        <section
          id="documentation"
          className="scroll-mt-14 border-t border-[#292D2A] py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 border-b border-[#292D2A] pb-8 sm:flex-row sm:items-end">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#C6F52A]">
                  03 / Documentation
                </p>
                <h2 className="mt-3 text-2xl font-semibold tracking-[-0.025em] text-[#F5F5F5] sm:text-3xl">
                  Built on transparent engineering foundations.
                </h2>
              </div>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 font-mono text-xs text-[#A0A5A1] transition-colors hover:text-[#C6F52A]"
              >
                Open Workspace
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="divide-y divide-[#292D2A]">
              {docsHighlights.map((doc) => {
                const Icon = doc.icon;
                return (
                  <div
                    key={doc.title}
                    className="grid grid-cols-1 gap-4 py-7 sm:grid-cols-12 sm:items-center"
                  >
                    <div className="flex items-center gap-3 sm:col-span-4">
                      <Icon className="h-4 w-4 shrink-0 text-[#C6F52A]" />
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6E7470]">
                          {doc.label}
                        </p>
                        <h3 className="text-sm font-semibold text-[#F5F5F5] sm:text-base">
                          {doc.title}
                        </h3>
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed text-[#A0A5A1] sm:col-span-6">
                      {doc.description}
                    </p>

                    <div className="sm:col-span-2 sm:text-right">
                      <Link
                        href={doc.href}
                        className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#F5F5F5] transition-colors hover:text-[#C6F52A]"
                      >
                        {doc.cta}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final Call to Action — Editorial, Generous Whitespace */}
        <section className="border-t border-[#292D2A] bg-[#0B0E0C] py-24 sm:py-30">
          <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
            <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#C6F52A]">
                  Write better. Build smarter.
                </p>
                <h2 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-[#F5F5F5] sm:text-4xl lg:text-5xl leading-[1.08]">
                  Elevate every code review before it reaches production.
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/dashboard/review"
                  className="inline-flex h-10 items-center gap-2 rounded-md bg-[#C6F52A] px-5 text-sm font-semibold text-[#080A09] transition-colors duration-150 hover:bg-[#B8E620] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E0C]"
                >
                  Start a Code Review
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex h-10 items-center rounded-md border border-[#292D2A] px-5 text-sm font-medium text-[#F5F5F5] transition-colors duration-150 hover:border-[#3A403C] hover:bg-[#121614]"
                >
                  Sign Up
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
