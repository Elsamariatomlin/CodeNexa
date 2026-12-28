"use client";

import React from "react";

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: SwitchProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-[#111512] dark:text-[#F5F5F5]">
          {label}
        </span>
        {description && (
          <span className="text-xs text-[#5E645F] dark:text-[#A0A5A1]">
            {description}
          </span>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-10.5 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#0D100E] disabled:cursor-not-allowed disabled:opacity-50 ${
          checked
            ? "bg-[#C6F52A]"
            : "bg-[#CFD4D0] dark:bg-[#292D2A]"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full transition-transform duration-150 ${
            checked
              ? "translate-x-4.5 bg-[#080A09]"
              : "translate-x-0.5 bg-white dark:bg-[#A0A5A1]"
          }`}
        />
      </button>
    </div>
  );
}
