import React from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  showBadge?: boolean;
  variant?: "default" | "landing";
  className?: string;
}

export function Logo({
  size = "md",
  showBadge = false,
  variant = "default",
  className = "",
}: LogoProps) {
  const markSize = {
    sm: "h-6 w-6",
    md: "h-7 w-7",
    lg: "h-8 w-8",
  }[size];

  const textClasses = {
    sm: "text-sm",
    md: "text-[15px]",
    lg: "text-lg",
  }[size];

  const isForcedDark = variant === "landing";

  return (
    <div
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
    >
      <svg
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className={`${markSize} shrink-0`}
      >
        <rect
          x="0.75"
          y="0.75"
          width="26.5"
          height="26.5"
          rx="5.25"
          fill="#0E110F"
          stroke="#292D2A"
          strokeWidth="1.5"
        />
        <path
          d="M11.5 9.25L6.75 14L11.5 18.75"
          stroke="#C6F52A"
          strokeWidth="2.1"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        <path
          d="M16.5 9.25L21.25 14L16.5 18.75"
          stroke="#F5F5F5"
          strokeWidth="2.1"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        <rect x="13.1" y="12.6" width="1.8" height="2.8" fill="#C6F52A" />
      </svg>
      <span
        className={`font-semibold tracking-[-0.03em] ${
          isForcedDark
            ? "text-[#F5F5F5]"
            : "text-[#111512] dark:text-[#F5F5F5]"
        } ${textClasses}`}
      >
        Code
        <span
          className={
            isForcedDark
              ? "text-[#C6F52A]"
              : "text-[#4D6B00] dark:text-[#C6F52A]"
          }
        >
          Nexa
        </span>
      </span>
      {showBadge && (
        <span className="rounded border border-[#C6F52A]/35 bg-[#C6F52A]/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#4D6B00] dark:text-[#C6F52A]">
          Beta
        </span>
      )}
    </div>
  );
}
