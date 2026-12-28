import type { Metadata } from "next";
import { ThemeProvider } from "@/context/ThemeContext";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "CodeNexa — AI-Powered Code Review Assistant",
    template: "%s | CodeNexa",
  },
  description:
    "Write better. Build smarter. CodeNexa is an AI-Powered Code Review Assistant for JavaScript and Python engineering teams.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
