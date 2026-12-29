"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Menu, Plus, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TableLampToggle } from "@/components/ui/TableLampToggle";
import { MOCK_NOTIFICATIONS } from "@/data/mockData";
import { AppNotification } from "@/types";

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
  const [notifications, setNotifications] =
    useState<AppNotification[]>(MOCK_NOTIFICATIONS);

  const pageTitle = PAGE_TITLES[pathname] || "Dashboard";
  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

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
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Toggle notifications"
            aria-expanded={notifOpen}
            className="relative inline-flex h-8.5 w-8.5 items-center justify-center rounded-md border border-[#D4D8D5] bg-white text-[#525853] transition-colors hover:bg-[#ECEEEC] hover:text-[#111512] dark:border-[#292D2A] dark:bg-[#0D100E] dark:text-[#A0A5A1] dark:hover:bg-[#141816] dark:hover:text-[#F5F5F5] cursor-pointer"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#C6F52A] ring-2 ring-white dark:ring-[#0D100E]" />
            )}
          </button>

          {notifOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setNotifOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute right-0 z-20 mt-2 w-80 overflow-hidden rounded-lg border border-[#D4D8D5] bg-white shadow-xl dark:border-[#292D2A] dark:bg-[#0D100E]">
                <div className="flex items-center justify-between border-b border-[#E6E9E6] px-4 py-3 dark:border-[#292D2A]">
                  <span className="text-xs font-semibold text-[#111512] dark:text-[#F5F5F5]">
                    Notifications ({unreadCount} unread)
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#4D6B00] hover:underline dark:text-[#C6F52A] cursor-pointer"
                    >
                      <Check className="h-3 w-3" />
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-72 divide-y divide-[#E6E9E6] overflow-y-auto dark:divide-[#292D2A]">
                  {notifications.map((item) => (
                    <div
                      key={item.id}
                      className={`px-4 py-3 text-xs ${
                        item.read
                          ? "bg-white dark:bg-[#0D100E]"
                          : "bg-[#F4F9DF]/60 dark:bg-[#C6F52A]/[0.05]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium text-[#111512] dark:text-[#F5F5F5]">
                          {item.title}
                        </p>
                        <span className="shrink-0 font-mono text-[10px] text-[#6E7470]">
                          {item.timeAgo}
                        </span>
                      </div>
                      <p className="mt-1 text-[#5E645F] dark:text-[#A0A5A1]">
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
