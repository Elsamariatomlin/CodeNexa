"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileCode2,
  History,
  BarChart3,
  Settings,
  UserCircle,
  X,
  LogOut,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { useAuth } from "@/context/AuthContext";
import { getInitials } from "@/lib/auth/validation";

export const DASHBOARD_NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Overview",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: "/dashboard/review",
    label: "New Code Review",
    icon: FileCode2,
    exact: false,
  },
  {
    href: "/dashboard/history",
    label: "Review History",
    icon: History,
    exact: false,
  },
  {
    href: "/dashboard/analytics",
    label: "Analytics",
    icon: BarChart3,
    exact: false,
  },
  {
    href: "/dashboard/settings",
    label: "Settings",
    icon: Settings,
    exact: false,
  },
  {
    href: "/dashboard/profile",
    label: "Profile",
    icon: UserCircle,
    exact: false,
  },
] as const;

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const { user, profile, signOut, isSigningOut } = useAuth();

  const displayName =
    profile.full_name.trim() || user.email.split("@")[0] || "Developer";
  const initials = getInitials(profile.full_name, user.email);

  const isActive = (href: string, exact: boolean) => {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#0A0D0B]">
      <div className="flex h-14 items-center justify-between border-b border-[#E6E9E6] px-5 dark:border-[#292D2A]">
        <Link href="/" onClick={onCloseMobile}>
          <Logo size="sm" />
        </Link>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-[#6E7470] hover:bg-[#ECEEEC] hover:text-[#111512] lg:hidden dark:hover:bg-[#141816] dark:hover:text-[#F5F5F5] cursor-pointer"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-3 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#6E7470]">
          Workspace
        </p>
        <nav className="space-y-0.5" aria-label="Dashboard navigation">
          {DASHBOARD_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                onClick={onCloseMobile}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-md border-l-2 px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "border-[#C6F52A] bg-[#EEF5C8]/60 text-[#111512] dark:bg-[#141816] dark:text-[#F5F5F5]"
                    : "border-transparent text-[#525853] hover:bg-[#F1F3F1] hover:text-[#111512] dark:text-[#A0A5A1] dark:hover:bg-[#111512] dark:hover:text-[#F5F5F5]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    active
                      ? "text-[#4D6B00] dark:text-[#C6F52A]"
                      : "text-[#6E7470] group-hover:text-[#111512] dark:group-hover:text-[#F5F5F5]"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 rounded-md border border-[#E2E5E2] bg-[#F6F7F6] p-3.5 dark:border-[#292D2A] dark:bg-[#0D100E]">
          <div className="flex items-center gap-2 font-mono text-[11px] font-medium text-[#111512] dark:text-[#F5F5F5]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#4D6B00] dark:text-[#C6F52A]" />
            <span>Authenticated Session</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#5E645F] dark:text-[#A0A5A1]">
            Protected by Supabase Auth &amp; PostgreSQL RLS. Static analysis and
            AI-powered code reviews are active.
          </p>
        </div>
      </div>

      <div className="border-t border-[#E6E9E6] p-3 dark:border-[#292D2A]">
        <div className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5">
          <Link
            href="/dashboard/profile"
            prefetch={false}
            onClick={onCloseMobile}
            className="flex min-w-0 items-center gap-2.5 rounded transition-opacity hover:opacity-85"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#C6F52A]/35 bg-[#C6F52A]/15 font-mono text-xs font-semibold text-[#3B5200] dark:text-[#C6F52A]">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#111512] dark:text-[#F5F5F5]">
                {displayName}
              </p>
              <p className="truncate text-[11px] text-[#5E645F] dark:text-[#A0A5A1]">
                {user.email}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={signOut}
            disabled={isSigningOut}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-md p-1.5 text-[#6E7470] transition-colors hover:bg-rose-50 hover:text-[#E5484D] disabled:opacity-50 dark:hover:bg-[#FF5C5C]/10 dark:hover:text-[#FF7A7A] cursor-pointer"
          >
            {isSigningOut ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#E6E9E6] lg:block dark:border-[#292D2A]">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-68 max-w-[82vw] border-r border-[#E6E9E6] shadow-xl dark:border-[#292D2A]">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
