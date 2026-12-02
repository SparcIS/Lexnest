"use client";

import { useState } from "react";
import type { BreakdownResult } from "@/lib/types";

const TABS = [
  { id: "hardWords", label: "Hard Words" },
  { id: "simple", label: "Simple Version" },
  { id: "why", label: "Why These Words" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const card =
  "animate-enter rounded-3xl border border-neutral-200/80 bg-white/90 p-5 shadow-[0_12px_34px_-20px_rgba(15,23,42,0.28)] backdrop-blur-sm sm:p-7 dark:border-neutral-800 dark:bg-neutral-900/90";

export default function SentenceBreakdown({
  data,
  sentence,
  showRussian,
}: {
  data: BreakdownResult;
  sentence: string;
  showRussian: boolean;
}) {
  const [tab, setTab] = useState<TabId>("hardWords");
  const isLong = sentence.length > 300;

  return (
    <article className={card + " flex flex-col gap-5"}>
      <p
        className={`whitespace-pre-wrap italic leading-relaxed text-neutral-700 dark:text-neutral-300 ${
          isLong ? "max-h-72 overflow-y-auto text-base" : "text-xl"
        }`}
      >
        &quot;{sentence}&quot;
      </p>

      {data.notice && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          {data.notice}
        </p>
      )}

      <section className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 dark:border-indigo-950 dark:bg-indigo-950/20">
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Translation
        </h3>
        <p className="whitespace-pre-wrap leading-relaxed">{data.translation}</p>
      </section>

      <div className="flex gap-1 rounded-xl bg-neutral-100 p-1.5 dark:bg-neutral-800">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === t.id
                ? "bg-white text-indigo-600 shadow-sm dark:bg-neutral-950 dark:text-indigo-400"
                : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "hardWords" && (
        <div className="flex flex-col gap-4">
          {data.hardWords.length === 0 ? (
            <p className="text-sm text-neutral-500">
              No hard words in this text.
            </p>
          ) : (
            data.hardWords.map((w, i) => (
              <div
                key={i}
                className="border-b border-neutral-100 pb-4 last:border-none last:pb-0 dark:border-neutral-800"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{w.word}</span>
                  {w.field && (
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                      {w.field}
                    </span>
                  )}
                  {w.register && (
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                      {w.register}
                    </span>
                  )}
                </div>
                {showRussian && (
                  <p className="mt-1 text-sm text-neutral-500">{w.ru}</p>
                )}
                {w.example && (
                  <p className="mt-1 text-sm italic text-neutral-600 dark:text-neutral-400">
                    &quot;{w.example}&quot;
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "simple" && (
        <div className="rounded-xl bg-neutral-50 p-4 dark:bg-neutral-800/50">
          <p className="whitespace-pre-wrap leading-relaxed">{data.simpleVersion}</p>
        </div>
      )}

      {tab === "why" && (
        <div className="rounded-xl bg-neutral-50 p-4 dark:bg-neutral-800/50">
          <p className="leading-relaxed text-neutral-600 dark:text-neutral-400">
            {data.toneAnalysis}
          </p>
        </div>
      )}
    </article>
  );
}
