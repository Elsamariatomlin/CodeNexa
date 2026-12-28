import React from "react";

export type BadgeVariant =
  | "default"
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "error"
  | "info"
  | "javascript"
  | "typescript"
  | "python"
  | "java"
  | "c"
  | "cpp"
  | "html"
  | "css";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantClasses: Record<BadgeVariant, string> = {
  default:
    "bg-[#ECEEEC] text-[#454B47] border-[#D4D8D5] dark:bg-[#141816] dark:text-[#A0A5A1] dark:border-[#292D2A]",
  primary:
    "bg-[#EBF7B8] text-[#3B5200] border-[#C6F52A] dark:bg-[#C6F52A]/10 dark:text-[#C6F52A] dark:border-[#C6F52A]/30",
  success:
    "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/30",
  warning:
    "bg-amber-50 text-amber-800 border-amber-200 dark:bg-[#EAB308]/10 dark:text-[#FACC15] dark:border-[#EAB308]/30",
  danger:
    "bg-rose-50 text-rose-800 border-rose-200 dark:bg-[#FF5C5C]/10 dark:text-[#FF7A7A] dark:border-[#FF5C5C]/30",
  error:
    "bg-rose-50 text-rose-800 border-rose-200 dark:bg-[#FF5C5C]/10 dark:text-[#FF7A7A] dark:border-[#FF5C5C]/30",
  info:
    "bg-[#ECEEEC] text-[#2F3531] border-[#CFD4D0] dark:bg-[#171C19] dark:text-[#D6DBD7] dark:border-[#343A36]",
  javascript:
    "bg-amber-50 text-amber-900 border-amber-200 dark:bg-[#EAB308]/10 dark:text-[#FACC15] dark:border-[#EAB308]/25",
  typescript:
    "bg-[#ECEEEC] text-[#1E2420] border-[#C6F52A] dark:bg-[#C6F52A]/12 dark:text-[#D8FF5C] dark:border-[#C6F52A]/35",
  python:
    "bg-[#EBF7B8] text-[#3B5200] border-[#BBE522] dark:bg-[#C6F52A]/10 dark:text-[#C6F52A] dark:border-[#C6F52A]/25",
  java:
    "bg-orange-50 text-orange-900 border-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:border-orange-500/30",
  c:
    "bg-stone-100 text-stone-800 border-stone-300 dark:bg-stone-500/10 dark:text-stone-300 dark:border-stone-500/30",
  cpp:
    "bg-stone-100 text-stone-900 border-stone-300 dark:bg-stone-400/10 dark:text-stone-200 dark:border-stone-400/30",
  html:
    "bg-orange-50 text-orange-900 border-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:border-orange-500/30",
  css:
    "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30",
};

export function Badge({
  variant = "default",
  className = "",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
