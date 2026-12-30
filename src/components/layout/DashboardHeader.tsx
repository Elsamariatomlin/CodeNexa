"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Menu, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TableLampToggle } from "@/components/ui/TableLampToggle";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Overview",
  "/dashboard/review": "New Code Review",
  "/dashboard/history": "Review History",
  "/dashboard/analytics": "Analytics",
  "/dashboard/settings": "Settings",
  "/dashboard/profile": "Profile",
};

interface DashboardHeaderProps {
  onOpenMobileMenu: () => void;
}

export function DashboardHeader({ onOpenMobileMenu }: DashboardHeaderProps) {
  const pathname = usePathname();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifButtonRef = useRef<HTMLButtonElement | null>(null);
  const notifPanelId = useId();

  const pageTitle = PAGE_TITLES[pathname] || "Dashboard";

  // Close notifications popover cleanly on Escape and restore trigger focus
  useEffect(() => {
    if (!notifOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotifOpen(false);
        notifButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [notifOpen]);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E6E9E6] bg-white/92 px-4 backdrop-blur-md transition-colors duration-500 ease-out sm:px-6 lg:px-8 dark:border-[#292D2A] dark:bg-[#080A09]/92">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-md border border-[#D4D8D5] bg-white text-[#111512] hover:bg-[#ECEEEC] lg:hidden dark:border-[#292D2A] dark:bg-[#0D100E] dark:text-[#F5F5F5] cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>

        <h1 className="text-sm font-semibold tracking-tight text-[#111512] sm:text-base dark:text-[#F5F5F5]">
          {pageTitle}
        </h1>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        {pathname !== "/dashboard/review" && (
          <Link
            href="/dashboard/review"
            prefetch={false}
            className="hidden sm:inline-flex"
          >
            <Button variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" />
              New Review
            </Button>
          </Link>
        )}

        <TableLampToggle />

        <div className="relative">
          <button
            ref={notifButtonRef}
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notifications"
            aria-expanded={notifOpen}
            aria-haspopup="dialog"
            aria-controls={notifPanelId}
            className="relative inline-flex h-8.5 w-8.5 items-center justify-center rounded-md border border-[#D4D8D5] bg-white text-[#525853] transition-colors hover:bg-[#ECEEEC] hover:text-[#111512] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] dark:border-[#292D2A] dark:bg-[#0D100E] dark:text-[#A0A5A1] dark:hover:bg-[#141816] dark:hover:text-[#F5F5F5] cursor-pointer"
          >
            <Bell className="h-4 w-4" />
          </button>

          {notifOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setNotifOpen(false)}
                aria-hidden="true"
              />
              <div
                id={notifPanelId}
                role="region"
                aria-label="Notifications panel"
                className="absolute right-0 z-20 mt-2 w-80 overflow-hidden rounded-lg border border-[#D4D8D5] bg-white shadow-xl dark:border-[#292D2A] dark:bg-[#0D100E]"
              >
                <div className="flex items-center justify-between border-b border-[#E6E9E6] px-4 py-3 dark:border-[#292D2A]">
                  <span className="text-xs font-semibold text-[#111512] dark:text-[#F5F5F5]">
                    Notifications
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      notifButtonRef.current?.focus();
                    }}
                    className="text-xs font-medium text-[#5E645F] hover:text-[#111512] focus-visible:outline-none focus-visible:underline dark:text-[#A0A5A1] dark:hover:text-[#F5F5F5] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <div className="px-4 py-6 text-center text-xs">
                  <p className="font-medium text-[#111512] dark:text-[#F5F5F5]">
                    No new notifications
                  </p>
                  <p className="mt-1 text-[#5E645F] dark:text-[#A0A5A1]">
                    Completed static and AI code reviews appear directly in your{" "}
                    <Link
                      href="/dashboard/history"
                      onClick={() => setNotifOpen(false)}
                      className="font-medium text-[#4D6B00] underline-offset-2 hover:underline dark:text-[#C6F52A]"
                    >
                      Review History
                    </Link>
                    .
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
