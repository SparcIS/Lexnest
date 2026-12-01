// Tiny typed fetch helpers for the client components.
// Each one calls a Route Handler in app/api/*.

import type {
  LookupResult,
  BreakdownResult,
  ChatMessage,
  GrammarResult,
  Level,
} from "./types";

async function postJSON<T>(url: string, body: unknown, label: string): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const message = (data as { error?: string }).error;
    throw new Error(message || `${label} failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export function apiLookup(word: string, level: Level) {
  return postJSON<LookupResult>("/api/lookup", { word, level }, "Lookup");
}

export function apiBreakdown(sentence: string) {
  return postJSON<BreakdownResult>("/api/breakdown", { sentence }, "Breakdown");
}

export function apiChat(word: string, messages: ChatMessage[]) {
  return postJSON<{ reply: string }>("/api/chat", { word, messages }, "Chat");
}

export function apiGrammar(text: string) {
  return postJSON<GrammarResult>("/api/grammar", { text }, "Grammar check");
}
