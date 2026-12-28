"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { TableLampToggle } from "@/components/ui/TableLampToggle";

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F6] text-[#111512] transition-colors duration-500 ease-out dark:bg-[#080A09] dark:text-[#F5F5F5]">
      <header className="flex h-14 items-center justify-between border-b border-[#E6E9E6] px-4 sm:px-6 lg:px-8 dark:border-[#292D2A]">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-medium text-[#5E645F] transition-colors hover:text-[#111512] sm:text-sm dark:text-[#A0A5A1] dark:hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to home
        </Link>

        <TableLampToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md">
          <div className="mb-7 flex flex-col items-center text-center">
            <Link href="/" className="mb-5">
              <Logo size="lg" />
            </Link>
            <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[#111512] dark:text-[#F5F5F5]">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-[#5E645F] dark:text-[#A0A5A1]">
              {subtitle}
            </p>
          </div>

          <div className="rounded-lg border border-[#DCDFD9] bg-white p-6 sm:p-7 dark:border-[#292D2A] dark:bg-[#0D100E]">
            {children}
          </div>

          {footer && (
            <div className="mt-5 text-center text-sm text-[#5E645F] dark:text-[#A0A5A1]">
              {footer}
            </div>
          )}

          <div className="mt-6 flex items-center justify-center gap-2 rounded-md border border-[#E2E5E2] bg-white/80 px-3.5 py-2.5 text-xs text-[#5E645F] dark:border-[#292D2A] dark:bg-[#0D100E] dark:text-[#A0A5A1]">
            <Shield className="h-3.5 w-3.5 shrink-0 text-[#4D6B00] dark:text-[#C6F52A]" />
            <span>
              Protected by Supabase Authentication &amp; PostgreSQL Row Level
              Security.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
