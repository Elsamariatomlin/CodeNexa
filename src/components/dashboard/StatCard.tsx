import React from "react";
import { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle: string;
  delta?: string;
  deltaPositive?: boolean;
  icon: LucideIcon;
}

export function StatCard({
  title,
  value,
  subtitle,
  delta,
  deltaPositive = true,
  icon: Icon,
}: StatCardProps) {
  return (
    <Card className="p-5 transition-colors hover:border-[#B8BEB9] dark:hover:border-[#3A403C]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5E645F] dark:text-[#A0A5A1]">
            {title}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#111512] dark:text-[#F5F5F5]">
            {value}
          </p>
        </div>
        <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#E2E5E2] bg-[#F6F7F6] text-[#4D6B00] dark:border-[#292D2A] dark:bg-[#121614] dark:text-[#C6F52A]">
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs">
        <span className="text-[#5E645F] dark:text-[#A0A5A1]">{subtitle}</span>
        {delta && (
          <span
            className={`font-mono font-medium ${
              deltaPositive
                ? "text-[#4D6B00] dark:text-[#C6F52A]"
                : "text-amber-700 dark:text-[#FACC15]"
            }`}
          >
            {delta}
          </span>
        )}
      </div>
    </Card>
  );
}
