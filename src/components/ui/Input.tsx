import React from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
}

export function Input({
  label,
  helperText,
  error,
  leftIcon,
  rightElement,
  id,
  className = "",
  ...props
}: InputProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="text-xs font-medium text-[#2F3531] sm:text-sm dark:text-[#D6DBD7]"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3 text-[#6E7470]">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          className={`h-10 w-full rounded-md border bg-white text-sm text-[#111512] placeholder:text-[#7E8580] transition-colors focus:outline-none focus:ring-1 focus:ring-[#C6F52A] focus:border-[#C6F52A] disabled:cursor-not-allowed disabled:bg-[#EFF1EF] disabled:text-[#6E7470] dark:bg-[#080A09] dark:text-[#F5F5F5] dark:placeholder:text-[#6E7470] dark:disabled:bg-[#0F1310] dark:disabled:text-[#6E7470] ${
            leftIcon ? "pl-9.5" : "pl-3.5"
          } ${rightElement ? "pr-10" : "pr-3.5"} ${
            error
              ? "border-[#FF5C5C] focus:border-[#FF5C5C] focus:ring-[#FF5C5C]"
              : "border-[#D4D8D5] dark:border-[#292D2A]"
          } ${className}`}
          aria-invalid={Boolean(error)}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-2.5 flex items-center">{rightElement}</div>
        )}
      </div>
      {error ? (
        <p className="text-xs text-[#E5484D] dark:text-[#FF7A7A]" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-[#6E7470] dark:text-[#A0A5A1]">{helperText}</p>
      ) : null}
    </div>
  );
}
