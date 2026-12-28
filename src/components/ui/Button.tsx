import React from "react";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-[#C6F52A] text-[#080A09] font-semibold hover:bg-[#B8E620] active:bg-[#AAD61A] border border-transparent",
  secondary:
    "bg-[#161B18] text-[#F5F5F5] hover:bg-[#1E2420] border border-[#292D2A] dark:bg-[#161B18] dark:text-[#F5F5F5] dark:hover:bg-[#1F2521]",
  outline:
    "bg-white text-[#181C19] border border-[#D4D8D5] hover:bg-[#EEF0EE] hover:border-[#B8BEB9] dark:bg-transparent dark:text-[#F5F5F5] dark:border-[#292D2A] dark:hover:bg-[#121614] dark:hover:border-[#3A403C]",
  ghost:
    "bg-transparent text-[#525853] border border-transparent hover:bg-[#ECEEEC] hover:text-[#111512] dark:text-[#A0A5A1] dark:hover:bg-[#141816] dark:hover:text-[#F5F5F5]",
  danger:
    "bg-[#E5484D] text-white hover:bg-[#D13B40] border border-transparent",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-md",
  md: "h-9.5 px-4 text-sm gap-2 rounded-md",
  lg: "h-10.5 px-5 text-sm gap-2 rounded-md",
};

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className = "",
  type = "button",
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F52A] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#080A09] disabled:pointer-events-none disabled:opacity-50 cursor-pointer ${
        variantClasses[variant]
      } ${sizeClasses[size]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
