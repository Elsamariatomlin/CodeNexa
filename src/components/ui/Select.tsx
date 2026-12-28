import React from "react";
import { ChevronDown } from "lucide-react";

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: SelectOption[];
  helperText?: string;
}

export function Select({
  label,
  options,
  helperText,
  id,
  className = "",
  ...props
}: SelectProps) {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label
          htmlFor={selectId}
          className="text-xs font-medium text-[#2F3531] sm:text-sm dark:text-[#D6DBD7]"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          className={`h-10 w-full appearance-none rounded-md border border-[#D4D8D5] bg-white pl-3.5 pr-9 text-sm text-[#111512] transition-colors focus:border-[#C6F52A] focus:outline-none focus:ring-1 focus:ring-[#C6F52A] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#292D2A] dark:bg-[#080A09] dark:text-[#F5F5F5] ${className}`}
          {...props}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7470]" />
      </div>
      {helperText && (
        <p className="text-xs text-[#6E7470] dark:text-[#A0A5A1]">{helperText}</p>
      )}
    </div>
  );
}
