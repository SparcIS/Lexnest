"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Sparkles, SpellCheck, BookOpen, Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

export default function SiteHeader() {
  const pathname = usePathname();
  const [theme, setTheme] = useState<Theme>("light");

  // Sync from the attribute the no-flash script already set on <html>.
  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "dark" ? "dark" : "light");
  }, []);

  function toggleTheme() {
    setTheme((prev) => {
      const next: Theme = prev === "light" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem("theme", next);
      } catch {}
      return next;
    });
  }

  const onGrammar = pathname === "/grammar";

  return (
    <header className="sticky top-0 z-10 border-b border-neutral-200/80 bg-[#faf9f7]/75 backdrop-blur-xl dark:border-neutral-800 dark:bg-neutral-950/75">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5 font-semibold tracking-tight">
          <span className="grid size-8 place-items-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-500/30 transition-transform group-hover:scale-105">
            <Sparkles size={16} aria-hidden />
          </span>
          <span className="text-lg">Lexnest</span>
        </Link>

        <nav className="flex items-center gap-1">
          <Link
            href={onGrammar ? "/" : "/grammar"}
            className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-neutral-600 transition-colors hover:bg-white hover:text-indigo-700 hover:shadow-sm dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-indigo-300"
          >
            {onGrammar ? (
              <>
                <BookOpen size={15} aria-hidden /> Dictionary
              </>
            ) : (
              <>
                <SpellCheck size={15} aria-hidden /> Grammar
              </>
            )}
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            className="rounded-xl p-2 text-neutral-600 transition-colors hover:bg-white hover:shadow-sm dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </nav>
      </div>
    </header>
  );
}
