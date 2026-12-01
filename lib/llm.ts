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
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        // fall through to the friendly error
      }
    }
    console.error("[llm] non-JSON reply:", raw.slice(0, 200));
    throw new Error(friendlyError);
  }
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
  return json ? "{" + text : text;
}

// ---------------------------------------------------------------------------
// Provider: Ollama (local models like qwen3:8b).
// Ready to use — set LLM_PROVIDER=ollama and have Ollama running:
//   ollama pull qwen3:8b && ollama serve
// ---------------------------------------------------------------------------

const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "qwen3:8b";

async function completeOllama({
  system,
  messages,
  maxTokens,
  json,
}: CompleteOptions): Promise<string> {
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
      options: { temperature: 0.3, num_predict: maxTokens },
    }),
  });

  if (!res.ok) {
    throw new Error(`Ollama request failed (${res.status})`);
  }
  const data = (await res.json()) as { message?: { content?: string } };
  return data.message?.content ?? "";
}
