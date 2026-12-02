"use client";

import { useState } from "react";
import {
  SpellCheck,
  Loader2,
  AlertCircle,
  Copy,
  Check,
  ChevronRight,
} from "lucide-react";
import { apiGrammar } from "@/lib/api";
import type { GrammarResult } from "@/lib/types";

const card =
  "animate-enter rounded-3xl border border-neutral-200/80 bg-white/90 p-5 shadow-[0_12px_34px_-20px_rgba(15,23,42,0.28)] backdrop-blur-sm sm:p-7 dark:border-neutral-800 dark:bg-neutral-900/90";

export default function GrammarCheck() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GrammarResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await apiGrammar(trimmed);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Grammar check failed");
    } finally {
      setLoading(false);
    }
  }

  function copyText() {
    if (!result) return;
    navigator.clipboard
      .writeText(result.corrected)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  }

  const noErrors = result !== null && result.changes.length === 0;

  return (
    <article className={card + " flex flex-col gap-5"}>
      <div className="flex items-center gap-2">
        <SpellCheck size={20} className="text-indigo-500" aria-hidden />
        <h2 className="text-2xl font-semibold tracking-tight">Grammar Check</h2>
      </div>
      <p className="text-sm text-neutral-500">
        Paste a paragraph and Lexnest will correct it gently — your voice stays
        intact.
      </p>

      <form onSubmit={handleCheck} className="flex flex-col gap-3">
        <textarea
          className="w-full resize-y rounded-2xl border border-neutral-200 bg-neutral-50/60 p-4 leading-relaxed outline-none transition placeholder:text-neutral-400 focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/15 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 dark:focus:bg-neutral-900"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste your English paragraph here…"
          rows={5}
          disabled={loading}
          maxLength={3000}
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-neutral-400">{text.length}/3000</span>
          <button
            type="submit"
            disabled={loading || !text.trim()}
            className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm shadow-indigo-500/30 transition-colors hover:bg-indigo-700 disabled:opacity-40"
          >
            {loading ? (
              <>
                <Loader2 size={15} className="animate-spin" aria-hidden />
                Checking…
              </>
            ) : (
              "Check grammar"
            )}
          </button>
        </div>
      </form>

      {error && !loading && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle size={16} aria-hidden />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Corrected text
            </h3>
            <button
              type="button"
              onClick={copyText}
              title="Copy corrected text"
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-neutral-500 transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>

          <p
            className={`rounded-xl p-4 leading-relaxed ${
              noErrors
                ? "bg-green-50 dark:bg-green-950/30"
                : "bg-neutral-50 dark:bg-neutral-800/50"
            }`}
          >
            {result.corrected}
          </p>

          {noErrors ? (
            <div className="flex items-center gap-2 text-sm text-green-700 dark:text-green-400">
              <Check size={16} aria-hidden />
              No grammatical errors found.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                What changed
              </h3>
              {result.changes.map((c, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800"
                >
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-red-700 line-through dark:bg-red-950/50 dark:text-red-300">
                      {c.original}
                    </span>
                    <ChevronRight
                      size={14}
                      className="text-neutral-400"
                      aria-hidden
                    />
                    <span className="rounded bg-green-100 px-1.5 py-0.5 text-green-700 dark:bg-green-950/50 dark:text-green-300">
                      {c.corrected}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-neutral-500">{c.reason}</p>
                </div>
              ))}
            </div>
          )}

          {result.overall && (
            <p className="text-sm italic text-neutral-500">{result.overall}</p>
          )}
        </div>
      )}
    </article>
  );
}
