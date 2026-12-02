"use client";

import { useEffect, useRef, useState } from "react";
import {
  Search,
  Volume2,
  History,
  Eye,
  EyeOff,
  Loader2,
  Send,
  MessageCircle,
  AlertCircle,
  Languages,
  Quote,
} from "lucide-react";
import { apiLookup, apiBreakdown, apiChat } from "@/lib/api";
import { speak, pickBestVoice } from "@/lib/tts";
import type { WordData, Level, ChatMessage, BreakdownResult } from "@/lib/types";
import SentenceBreakdown from "@/components/SentenceBreakdown";

const LEVELS: { id: Level; label: string }[] = [
  { id: "simple", label: "Simple" },
  { id: "medium", label: "Medium" },
  { id: "deep", label: "Deep" },
];

/** Must match MAX_CHARS in app/api/breakdown/route.ts. */
const MAX_TEXT_CHARS = 20000;

/** A word → dictionary lookup; anything with whitespace → text breakdown. */
const isText = (s: string) => /\s/.test(s);

/** Grow a textarea with its content (up to its CSS max-height). */
function autosize(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

/** Enter submits, Shift+Enter inserts a newline (for pasted multi-paragraph text). */
function submitOnEnter(e: React.KeyboardEvent<HTMLTextAreaElement>, submit: () => void) {
  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
    e.preventDefault();
    submit();
  }
}

// Storage keys keep the old "lexiq:" prefix on purpose: renaming them would
// wipe every user's saved history and chats after the rebrand.
const CHAT_KEY = (word: string) => `lexiq:chat:${word.toLowerCase()}`;
const CHAT_CAP = 40;

function loadChat(word: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_KEY(word));
    return raw ? (JSON.parse(raw) as ChatMessage[]) : [];
  } catch {
    return [];
  }
}

function saveChat(word: string, messages: ChatMessage[]) {
  try {
    localStorage.setItem(CHAT_KEY(word), JSON.stringify(messages.slice(-CHAT_CAP)));
  } catch {}
}

const card =
  "animate-enter rounded-3xl border border-neutral-200/80 bg-white/90 p-5 shadow-[0_12px_34px_-20px_rgba(15,23,42,0.28)] backdrop-blur-sm sm:p-7 dark:border-neutral-800 dark:bg-neutral-900/90";

export default function HomePage() {
  const [input, setInput] = useState("");
  const [wordData, setWordData] = useState<WordData | null>(null);
  const [loading, setLoading] = useState(false);
  const [levelLoading, setLevelLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRussian, setShowRussian] = useState(false);
  const [level, setLevel] = useState<Level>("medium");
  const [history, setHistory] = useState<string[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [sentenceData, setSentenceData] = useState<BreakdownResult | null>(null);
  // The text that was actually analyzed (the input box may be edited afterwards).
  const [analyzedText, setAnalyzedText] = useState("");
  const [loadingLabel, setLoadingLabel] = useState("Looking up…");
  const heroInputRef = useRef<HTMLTextAreaElement>(null);
  const compactInputRef = useRef<HTMLTextAreaElement>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Load history from localStorage after mount (avoids SSR hydration mismatch).
  useEffect(() => {
    try {
      const raw = localStorage.getItem("lexiq:history");
      if (raw) setHistory(JSON.parse(raw) as string[]);
    } catch {}
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, chatLoading]);

  // Warm up speech voices (some browsers load them asynchronously).
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const handler = () => pickBestVoice();
    window.speechSynthesis.getVoices();
    handler();
    window.speechSynthesis.addEventListener("voiceschanged", handler);
    return () =>
      window.speechSynthesis.removeEventListener("voiceschanged", handler);
  }, []);

  function rememberHistory(term: string) {
    setHistory((h) => {
      const updated = [
        term,
        ...h.filter((w) => w.toLowerCase() !== term.toLowerCase()),
      ].slice(0, 20);
      try {
        localStorage.setItem("lexiq:history", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }

  // Keep the textarea height in sync when input changes programmatically.
  // Also re-run when the compact box first appears (results/loading state).
  useEffect(() => {
    autosize(heroInputRef.current);
    autosize(compactInputRef.current);
  }, [input, loading, wordData, sentenceData]);

  async function doBreakdown(sentence: string) {
    setLoading(true);
    setLoadingLabel(sentence.length > 1200 ? "Translating a long text… this can take a moment" : "Translating…");
    setError(null);
    setWordData(null);
    setSentenceData(null);
    try {
      const data = await apiBreakdown(sentence);
      setSentenceData(data);
      setAnalyzedText(sentence);
      rememberHistory(sentence);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function doLookup(word: string, lvl: Level) {
    setLoading(true);
    setLoadingLabel("Looking up…");
    setError(null);
    setSentenceData(null);
    setChatMessages(loadChat(word));
    setChatError(null);
    try {
      const data = await apiLookup(word, lvl);
      setWordData({
        word: data.word,
        pronunciation: data.pronunciation,
        partOfSpeech: data.partOfSpeech,
        levels: {
          simple: lvl === "simple" ? data.definition : null,
          medium: lvl === "medium" ? data.definition : null,
          deep: lvl === "deep" ? data.definition : null,
        },
        examples: data.examples,
      });
      rememberHistory(word);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function fetchLevel(newLevel: Level) {
    if (!wordData || wordData.levels[newLevel]) return;
    setLevelLoading(true);
    setError(null);
    try {
      const data = await apiLookup(wordData.word, newLevel);
      setWordData((prev) =>
        prev
          ? { ...prev, levels: { ...prev.levels, [newLevel]: data.definition } }
          : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLevelLoading(false);
    }
  }

  function handleSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const w = input.trim();
    if (!w || loading) return;
    if (w.length > MAX_TEXT_CHARS) {
      setError(`Text too long (max ${MAX_TEXT_CHARS.toLocaleString("en")} characters, you have ${w.length.toLocaleString("en")}).`);
      return;
    }
    if (isText(w)) doBreakdown(w);
    else doLookup(w, level);
  }

  function onLevelChange(newLevel: Level) {
    setLevel(newLevel);
    if (wordData && !wordData.levels[newLevel]) fetchLevel(newLevel);
  }

  function pickFromHistory(w: string) {
    setInput(w);
    setHistoryOpen(false);
    if (isText(w)) doBreakdown(w);
    else doLookup(w, level);
  }

  async function submitChat(text: string) {
    if (!text || chatLoading || !wordData) return;
    const newMessages: ChatMessage[] = [
      ...chatMessages,
      { role: "user", content: text },
    ];
    setChatMessages(newMessages);
    setChatInput("");
    setChatLoading(true);
    setChatError(null);
    try {
      const { reply } = await apiChat(wordData.word, newMessages);
      setChatMessages((prev) => {
        const updated: ChatMessage[] = [
          ...prev,
          { role: "assistant", content: reply },
        ];
        saveChat(wordData.word, updated);
        return updated;
      });
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Chat failed");
    } finally {
      setChatLoading(false);
    }
  }

  function sendChat(e?: React.FormEvent) {
    if (e) e.preventDefault();
    void submitChat(chatInput.trim());
  }

  const currentDefinition = wordData ? wordData.levels[level] : null;
  const showResults = Boolean(wordData || sentenceData || loading);

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      {/* Toolbar: RU toggle + History */}
      {showResults && (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowRussian((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm text-neutral-600 transition-colors hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            {showRussian ? <EyeOff size={14} /> : <Eye size={14} />} RU
          </button>
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm text-neutral-600 transition-colors hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <History size={14} /> History
          </button>
        </div>
      )}

      {historyOpen && (
        <div className={card}>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">
            Recent
          </h3>
          {history.length === 0 ? (
            <p className="text-sm text-neutral-500">No words yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {history.map((w, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => pickFromHistory(w)}
                  className="max-w-full truncate rounded-full bg-neutral-100 px-3 py-1 text-sm text-neutral-700 transition-colors hover:bg-indigo-100 hover:text-indigo-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-indigo-950 dark:hover:text-indigo-300"
                >
                  {w}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Empty-state hero with search */}
      {!showResults && !error && (
        <section className="animate-enter flex flex-col items-center gap-5 py-10 text-center sm:py-16">
          <div className="rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-xs font-semibold tracking-wide text-indigo-700 dark:border-indigo-900/70 dark:bg-indigo-950/50 dark:text-indigo-300">
            YOUR ENGLISH COMPANION
          </div>
          <h2 className="max-w-2xl text-4xl font-semibold tracking-tight text-neutral-950 sm:text-5xl dark:text-white">
            Learn the meaning behind every word.
          </h2>
          <p className="max-w-lg text-base leading-relaxed text-neutral-600 dark:text-neutral-400">
            Type any English word or short sentence. Lexnest will explain it, give
            examples, and read it out loud.
          </p>
          <form onSubmit={handleSearch} className="relative mt-2 w-full max-w-xl">
            <Search
              size={18}
              className="pointer-events-none absolute left-4 top-[1.15rem] text-neutral-400"
              aria-hidden
            />
            <textarea
              ref={heroInputRef}
              rows={1}
              className="block max-h-64 w-full resize-none overflow-y-auto rounded-2xl border border-neutral-200 bg-white py-4 pl-12 pr-28 text-left text-[15px] shadow-lg shadow-neutral-200/50 outline-none transition placeholder:text-neutral-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:placeholder:text-neutral-500 dark:shadow-none"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => submitOnEnter(e, () => handleSearch())}
              placeholder="Type a word, a sentence, or paste a text…"
              disabled={loading}
              autoFocus
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="absolute right-2 top-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Explore
            </button>
          </form>
          <p className="text-xs text-neutral-400">Try “curious” or “The data points to a clear trend.” · Shift+Enter for a new line</p>
        </section>
      )}

      {/* Compact search once we have results */}
      {showResults && (
          <form onSubmit={handleSearch} className="relative animate-enter">
          <Search
            size={16}
            className="pointer-events-none absolute left-4 top-[0.95rem] text-neutral-400"
            aria-hidden
          />
          <textarea
            ref={compactInputRef}
            rows={1}
            className="block max-h-48 w-full resize-none overflow-y-auto rounded-2xl border border-neutral-200 bg-white py-3 pl-11 pr-4 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:placeholder:text-neutral-500"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => submitOnEnter(e, () => handleSearch())}
            placeholder="Type a word, a sentence, or paste a text…"
            disabled={loading}
          />
        </form>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-neutral-500">
          <Loader2 size={18} className="animate-spin" aria-hidden />
          {loadingLabel}
        </div>
      )}

      {error && !loading && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
          <div>
            <div className="font-medium">Something went wrong</div>
            <div className="text-sm opacity-90">{error}</div>
          </div>
        </div>
      )}

      {/* Sentence breakdown */}
      {!loading && sentenceData && (
        <SentenceBreakdown
          data={sentenceData}
          sentence={analyzedText}
          showRussian={showRussian}
        />
      )}

      {/* Word card */}
      {!loading && wordData && (
        <article className={card + " flex flex-col gap-6"}>
          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{wordData.word}</h2>
            <button
              type="button"
              onClick={() => speak(wordData.word)}
              title="Hear pronunciation"
              className="rounded-xl border border-neutral-200 p-2 text-neutral-500 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 dark:border-neutral-700 dark:hover:bg-neutral-800"
            >
              <Volume2 size={20} />
            </button>
          </div>

          <div className="-mt-3 flex items-center gap-2 text-sm text-neutral-500">
            {wordData.pronunciation && <span>{wordData.pronunciation}</span>}
            {wordData.partOfSpeech && (
              <>
                <span>·</span>
                <span className="italic">{wordData.partOfSpeech}</span>
              </>
            )}
          </div>

          {/* Level tabs */}
          <div className="flex gap-1 rounded-xl bg-neutral-100 p-1.5 dark:bg-neutral-800">
            {LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => onLevelChange(l.id)}
                className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  level === l.id
                    ? "bg-white text-indigo-600 shadow-sm dark:bg-neutral-950 dark:text-indigo-400"
                    : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          {/* Definition */}
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Definition
            </h3>
            {levelLoading && !currentDefinition ? (
              <div className="flex items-center gap-2 text-sm text-neutral-500">
                <Loader2 size={16} className="animate-spin" aria-hidden />
                Loading {level}…
              </div>
            ) : currentDefinition ? (
              <>
                <p className="leading-relaxed">{currentDefinition.en}</p>
                {showRussian && currentDefinition.ru && (
                  <p className="mt-1 text-neutral-500">{currentDefinition.ru}</p>
                )}
              </>
            ) : null}
          </section>

          {/* Examples */}
          {wordData.examples?.length > 0 && (
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Examples
              </h3>
              <div className="flex flex-col gap-3">
                {wordData.examples.map((ex, i) => (
                  <div key={i}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="leading-relaxed">{ex.en}</p>
                      <button
                        type="button"
                        onClick={() => speak(ex.en)}
                        title="Hear"
                        className="mt-0.5 shrink-0 rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-indigo-600 dark:hover:bg-neutral-800"
                      >
                        <Volume2 size={16} />
                      </button>
                    </div>
                    {showRussian && ex.ru && (
                      <p className="text-sm text-neutral-500">{ex.ru}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Chat */}
          <section className="border-t border-neutral-200 pt-5 dark:border-neutral-800">
            <div className="mb-3 flex items-center gap-2">
              <MessageCircle size={16} className="text-indigo-500" aria-hidden />
              <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Ask about this word
              </h3>
            </div>

            {chatMessages.length === 0 && !chatLoading && (
              <p className="mb-3 text-sm text-neutral-500">
                Ask anything about <em>&quot;{wordData.word}&quot;</em> — why it
                exists, how it connects to other ideas, or ask to translate a part.
              </p>
            )}

            <div className="mb-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  void submitChat(
                    `Translate “${wordData.word}” into Russian. Include its most common meaning and one short example.`,
                  )
                }
                disabled={chatLoading}
                className="flex items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 transition hover:border-indigo-200 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:bg-indigo-950"
              >
                <Languages size={14} aria-hidden /> Translate to Russian
              </button>
              <button
                type="button"
                onClick={() =>
                  void submitChat(
                    `Give me one simple, natural example sentence using “${wordData.word}”. Then translate the sentence into Russian.`,
                  )
                }
                disabled={chatLoading}
                className="flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <Quote size={14} aria-hidden /> Show an example
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {chatMessages.map((m, i) => (
                <div
                  key={i}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${
                      m.role === "user"
                        ? "bg-indigo-600 text-white"
                        : "bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100"
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="flex justify-start">
                  <div className="flex items-center gap-2 rounded-2xl bg-neutral-100 px-3.5 py-2 text-sm text-neutral-500 dark:bg-neutral-800">
                    <Loader2 size={14} className="animate-spin" aria-hidden />
                    Thinking…
                  </div>
                </div>
              )}
              {chatError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                >
                  <AlertCircle size={15} aria-hidden />
                  <span>{chatError}</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={sendChat} className="mt-3 flex gap-2">
              <input
                className="flex-1 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={`Ask about "${wordData.word}"…`}
                disabled={chatLoading}
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                title="Send"
                className="flex items-center justify-center rounded-xl bg-indigo-600 px-3.5 text-white transition-colors hover:bg-indigo-700 disabled:opacity-40"
              >
                <Send size={16} />
              </button>
            </form>
          </section>
        </article>
      )}
    </div>
  );
}
