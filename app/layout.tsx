import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";

// next/font self-hosts the font at build time — no layout shift, no external request.
const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Lexnest — English learning tool",
  description:
    "Look up words, break down sentences, and check grammar — powered by AI (Claude or a local model).",
};

// Runs before React hydrates so the correct theme is applied with no flash.
const themeScript = `
try {
  var t = localStorage.getItem('theme');
  document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
} catch (e) {}
`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <SiteHeader />
        <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
          {children}
        </main>
      </body>
    </html>
  );
}
