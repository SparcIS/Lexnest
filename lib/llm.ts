// lib/llm.ts — one place that knows how to talk to a language model.
//
// Every Route Handler calls `complete()` and never imports a provider directly.
// Switch providers with an env var — no route code changes:
//
//   LLM_PROVIDER=anthropic   (default) → Claude via the Anthropic API
//   LLM_PROVIDER=ollama                → a local model (e.g. qwen3:8b) via Ollama
//
// This is the seam that makes "swap the cloud API for a local model" a config
// flip instead of a rewrite.

import Anthropic from "@anthropic-ai/sdk";
import { escapeControlCharsInStrings } from "./text";

export interface LlmMessage {
  role: "user" | "assistant";
  content: string;
}

export interface CompleteOptions {
  /** System prompt / instructions. */
  system: string;
  /** Conversation so far (usually a single user turn). */
  messages: LlmMessage[];
  /** Max tokens to generate. */
  maxTokens: number;
  /** Hint that we expect strict JSON back (constrains local models). */
  json?: boolean;
}

const PROVIDER = process.env.LLM_PROVIDER ?? "anthropic";

/**
 * Thrown when a JSON reply was cut off by `maxTokens`. A truncated JSON object
 * can never be parsed, so callers can catch this and retry with a smaller
 * piece of input (see the breakdown route) instead of showing a parse error.
 */
export class LlmTruncatedError extends Error {
  constructor(message = "The model's answer was cut off (output limit reached).") {
    super(message);
    this.name = "LlmTruncatedError";
  }
}

/** Generate a completion and return the raw text (caller parses JSON if needed). */
export async function complete(opts: CompleteOptions): Promise<string> {
  if (PROVIDER === "ollama") return completeOllama(opts);
  return completeAnthropic(opts);
}

/** Strip ```json code fences some models wrap around JSON. */
export function stripFences(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

/**
 * Parse a model reply that should be JSON. Strips code fences, then salvages
 * the first {...} block if prose surrounds it. Throws `friendlyError`
 * (safe to show the user) when no JSON can be recovered.
 */
export function parseJsonReply(raw: string, friendlyError: string) {
  const text = stripFences(raw);
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  const candidates = [text];
  if (start !== -1 && end > start) candidates.push(text.slice(start, end + 1));
  // Models often emit literal newlines inside JSON strings (multi-paragraph
  // translations) — JSON.parse rejects those, so also try an escaped copy.
  for (const c of [...candidates]) candidates.push(escapeControlCharsInStrings(c));
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch {
      // try the next candidate
    }
  }
  console.error("[llm] non-JSON reply:", raw.slice(0, 200));
  throw new Error(friendlyError);
}

// ---------------------------------------------------------------------------
// Provider: Anthropic (Claude) — the default.
// ---------------------------------------------------------------------------

let anthropicClient: Anthropic | null = null;
function anthropic(): Anthropic {
  return (anthropicClient ??= new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
  }));
}

const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL ?? "claude-haiku-4-5-20251001";

async function completeAnthropic({
  system,
  messages,
  maxTokens,
  json,
}: CompleteOptions): Promise<string> {
  // Cache the system prompt, and the last assistant turn so a growing chat
  // reuses its cached prefix (a no-op below 4096 tokens, ~10x cheaper above).
  const lastAssistantIdx = messages.map((m) => m.role).lastIndexOf("assistant");
  const msgs: Anthropic.MessageParam[] = messages.map((m, i) =>
    i === lastAssistantIdx
      ? {
          role: m.role,
          content: [
            {
              type: "text",
              text: m.content,
              cache_control: { type: "ephemeral" },
            },
          ],
        }
      : { role: m.role, content: m.content },
  );

  // Prefill "{" when JSON is expected: the reply can then only continue the
  // object we opened — it cannot start with prose like "Understood…".
  if (json) {
    msgs.push({ role: "assistant", content: "{" });
  }

  const res = await anthropic().messages.create({
    model: ANTHROPIC_MODEL,
    max_tokens: maxTokens,
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages: msgs,
  });

  const text = res.content
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("");
  if (res.stop_reason === "max_tokens") {
    console.warn(`[llm] reply hit max_tokens (${maxTokens})`);
    if (json) throw new LlmTruncatedError();
  }
  return json ? "{" + text : text;
}

// ---------------------------------------------------------------------------
// Provider: Ollama (local models like qwen3:8b).
// Ready to use — set LLM_PROVIDER=ollama and have Ollama running:
//   ollama pull qwen3:8b && ollama serve
// ---------------------------------------------------------------------------

const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "qwen3:8b";
// Ollama's default context window (2048–4096 tokens depending on version) is
// far too small for long texts: it silently drops the START of the prompt —
// i.e. the system prompt — and the model then ignores the output format.
// We always send an explicit num_ctx, growing it when the request needs more.
const OLLAMA_NUM_CTX = Number(process.env.OLLAMA_NUM_CTX) || 8192;
const OLLAMA_NUM_CTX_MAX = Number(process.env.OLLAMA_NUM_CTX_MAX) || 32768;

function ollamaContextSize(promptChars: number, maxTokens: number): number {
  // ~3 chars per token is a safe (over)estimate for mixed English/Russian.
  const needed = Math.ceil(promptChars / 3) + maxTokens + 256;
  let ctx = OLLAMA_NUM_CTX;
  while (ctx < needed && ctx < OLLAMA_NUM_CTX_MAX) ctx *= 2;
  return Math.min(ctx, OLLAMA_NUM_CTX_MAX);
}

async function completeOllama({
  system,
  messages,
  maxTokens,
  json,
}: CompleteOptions): Promise<string> {
  const promptChars =
    system.length + messages.reduce((n, m) => n + m.content.length, 0);
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      messages: [{ role: "system", content: system }, ...messages],
      stream: false,
      // Qwen3 emits <think>…</think> by default — turn it off for clean output.
      think: false,
      // Constrain to valid JSON when the caller expects it.
      format: json ? "json" : undefined,
      options: {
        temperature: 0.3,
        num_predict: maxTokens,
        num_ctx: ollamaContextSize(promptChars, maxTokens),
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Ollama request failed (${res.status})`);
  }
  const data = (await res.json()) as {
    message?: { content?: string };
    done_reason?: string;
  };
  if (data.done_reason === "length") {
    console.warn(`[llm] reply hit num_predict (${maxTokens})`);
    if (json) throw new LlmTruncatedError();
  }
  return data.message?.content ?? "";
}
