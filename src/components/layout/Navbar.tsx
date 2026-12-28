"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/ui/Logo";

const navLinks = [
  { href: "#product", label: "Product" },
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How It Works" },
  { href: "#documentation", label: "Documentation" },
];

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-[#292D2A] bg-[#080A09]/92 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080A09]"
        >
          <Logo size="md" variant="landing" />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-8 md:flex"
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-[13px] font-medium text-[#A0A5A1] transition-colors duration-150 hover:text-[#F5F5F5]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            href="/login"
            className="inline-flex h-8 items-center rounded-md px-3 text-[13px] font-medium text-[#A0A5A1] transition-colors duration-150 hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A]"
          >
            Sign In
          </Link>
          <Link
            href="/signup"
            className="inline-flex h-8 items-center rounded-md bg-[#C6F52A] px-3.5 text-[13px] font-semibold text-[#080A09] transition-colors duration-150 hover:bg-[#B8E620] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080A09]"
          >
            Sign Up
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileMenuOpen}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#292D2A] text-[#F5F5F5] transition-colors hover:bg-[#121614] md:hidden cursor-pointer"
        >
          {mobileMenuOpen ? (
            <X className="h-4 w-4" />
          ) : (
            <Menu className="h-4 w-4" />
          )}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-[#292D2A] bg-[#080A09] px-5 py-4 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-2.5 py-2 text-sm font-medium text-[#A0A5A1] transition-colors hover:bg-[#121614] hover:text-[#F5F5F5]"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2 border-t border-[#292D2A] pt-4">
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="inline-flex h-9 items-center justify-center rounded-md border border-[#292D2A] text-sm font-medium text-[#F5F5F5] transition-colors hover:bg-[#121614]"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              onClick={() => setMobileMenuOpen(false)}
              className="inline-flex h-9 items-center justify-center rounded-md bg-[#C6F52A] text-sm font-semibold text-[#080A09] transition-colors hover:bg-[#B8E620]"
            >
              Sign Up
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
