import React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export function Card({
  className = "",
  padded = false,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-lg border border-[#DCDFD9] bg-white dark:border-[#292D2A] dark:bg-[#0D100E] ${
        padded ? "p-5 sm:p-6" : ""
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex flex-col gap-1 border-b border-[#E6E9E6] px-5 py-4 sm:px-6 dark:border-[#292D2A] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={`text-sm font-semibold tracking-tight text-[#111512] sm:text-base dark:text-[#F5F5F5] ${className}`}
      {...props}
    >
      {children}
    </h3>
  );
}

export function CardDescription({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={`text-xs text-[#5E645F] sm:text-sm dark:text-[#A0A5A1] ${className}`}
      {...props}
    >
      {children}
    </p>
  );
}

export function CardContent({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`px-5 py-4 sm:px-6 sm:py-5 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex items-center justify-between border-t border-[#E6E9E6] px-5 py-3.5 sm:px-6 dark:border-[#292D2A] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
