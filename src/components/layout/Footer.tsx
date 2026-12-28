import React from "react";
import Link from "next/link";
import { Logo } from "@/components/ui/Logo";

export function Footer() {
  return (
    <footer className="border-t border-[#292D2A] bg-[#080A09]">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <Logo size="md" variant="landing" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#A0A5A1]">
              AI-Powered Code Review Assistant built for engineering teams that
              prioritize reliability, security, and maintainability.
            </p>
            <p className="mt-4 font-mono text-xs tracking-wide text-[#C6F52A]">
              Write better. Build smarter.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <div>
              <h4 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
                Product
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <a
                    href="#product"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    Interface
                  </a>
                </li>
                <li>
                  <a
                    href="#features"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    Capabilities
                  </a>
                </li>
                <li>
                  <a
                    href="#how-it-works"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    How It Works
                  </a>
                </li>
                <li>
                  <a
                    href="#documentation"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    Documentation
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
                Workspace
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link
                    href="/dashboard"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    Dashboard
                  </Link>
                </li>
                <li>
                  <Link
                    href="/dashboard/review"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    New Code Review
                  </Link>
                </li>
                <li>
                  <Link
                    href="/dashboard/history"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    Review History
                  </Link>
                </li>
                <li>
                  <Link
                    href="/dashboard/analytics"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    Analytics
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#6E7470]">
                Account
              </h4>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link
                    href="/login"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link
                    href="/signup"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    Sign Up
                  </Link>
                </li>
                <li>
                  <Link
                    href="/forgot-password"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    Reset Password
                  </Link>
                </li>
                <li>
                  <Link
                    href="/dashboard/profile"
                    className="text-[#A0A5A1] transition-colors hover:text-[#F5F5F5]"
                  >
                    Profile
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#292D2A] pt-6 text-xs text-[#6E7470] sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} CodeNexa. All rights reserved.</p>
          <p className="font-mono text-[11px] text-[#6E7470]">
            JavaScript · Python · Static Analysis · AI Review Intelligence
          </p>
        </div>
      </div>
    </footer>
  );
}
