// Shared types used by both the API routes and the client components.

export type Level = "simple" | "medium" | "deep";

export interface Definition {
  en: string;
  ru: string;
}

export interface Example {
  en: string;
  ru: string;
}

/** Raw shape returned by POST /api/lookup */
export interface LookupResult {
  word: string;
  level: Level;
  pronunciation: string;
  partOfSpeech: string;
  definition: Definition;
  examples: Example[];
}

/** Client-side view model: definitions for each level are filled in lazily. */
export interface WordData {
  word: string;
  pronunciation: string;
  partOfSpeech: string;
  levels: Record<Level, Definition | null>;
  examples: Example[];
}

export interface HardWord {
  word: string;
  ru: string;
  field?: string;
  register?: string;
  example?: string;
}

/** Returned by POST /api/breakdown */
export interface BreakdownResult {
  translation: string;
  hardWords: HardWord[];
  simpleVersion: string;
  toneAnalysis: string;
  /** Set when only part of the analysis could be produced (e.g. translation-only model). */
  notice?: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface GrammarChange {
  original: string;
  corrected: string;
  reason: string;
}

/** Returned by POST /api/grammar */
export interface GrammarResult {
  corrected: string;
  changes: GrammarChange[];
  overall: string;
}
