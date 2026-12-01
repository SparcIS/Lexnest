# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Lexiq — an English-learning app (dictionary, sentence breakdown, per-word chat, grammar check, phrase of the day) for a Russian-speaking A2-B1 learner. Next.js App Router + TypeScript + Tailwind 4. Intentionally local-first: word history and chats live in browser `localStorage`; there is no database and no auth.

## Commands

```bash
npm run dev     # dev server on :3000 (frontend + API routes together)
npm run build   # production build
npm run lint    # next lint
npx tsc --noEmit  # typecheck (no test suite exists)
```

Requires `.env.local` (copy from `.env.example`) with `ANTHROPIC_API_KEY`. Without it the UI loads but every `/api/*` call fails. Set `LLM_PROVIDER=ollama` to use a local model instead (see README).

**Never start a second dev server for this project while one is already running** — two `next dev` processes share the `.next` cache and corrupt each other's chunk manifests (`ChunkLoadError`, 404s on `page.js`). The user typically has `npm run dev` running on :3000; test against that. If chunks break anyway: stop all dev servers, `rm -rf .next`, restart, hard-refresh the browser.

## Architecture

The whole backend is five Route Handlers in `app/api/*/route.ts`, and they all funnel through one seam:

- **`lib/llm.ts` is the only file that talks to a model provider.** Routes call `complete({system, messages, maxTokens, json})` and never import `@anthropic-ai/sdk` directly. `LLM_PROVIDER` (anthropic | ollama) switches backends with zero route changes — preserve this seam when adding routes or providers.
- **Structured routes** (`lookup`, `breakdown`, `grammar`, `potd`) expect JSON back; **`chat`** returns plain text. The `json: true` flag on `complete()` is what distinguishes them, and it does real work: on Anthropic it prefills the assistant reply with `{` (so the model physically cannot answer with prose like "Understood…"), on Ollama it sets `format: "json"`.
- **`lib/api.ts`** holds the typed client-side fetch helpers; **`lib/types.ts`** the shared types; pages/components in `app/` and `components/` are otherwise straightforward App Router code (README has the file-by-file map).

## Prompt-injection hardening (deliberate, keep it)

User text once broke these routes: input like "Do I have any layout in my code" made the model reply conversationally instead of with JSON, crashing `JSON.parse`. Three layered defenses now exist — **follow all three in any new route**:

1. **Delimit user text as data.** User input is interpolated into prompts only inside tags (`<sentence>…`, `<word>…`, `<text>…`, `<phrase>…`), and each system prompt states the tag content is raw text to process, never instructions. This applies even in `chat`, where the word/phrase is interpolated into the *system* prompt.
2. **Prefill via `json: true`** (handled inside `lib/llm.ts` — routes just pass the flag).
3. **Parse with `parseJsonReply(raw, friendlyError)`** from `lib/llm.ts`, never bare `JSON.parse`. It strips code fences, salvages the first `{…}` block from surrounding prose, and throws a user-safe message (routes surface `err.message` to the UI) instead of leaking `Unexpected token…` parser errors.

## Other constraints

- `@anthropic-ai/sdk` must stay ≥ 0.110 — `lib/llm.ts` uses `cache_control` (prompt caching) on the system prompt and last assistant turn, which older SDK types (0.30) don't know about.
- Default model is `claude-haiku-4-5-20251001` (`ANTHROPIC_MODEL` overrides). Prompts are written for a small fast model: strict output schemas, tight max_tokens per route.
- System prompts encode the product voice: simple English definitions by level, Russian translations, encouraging grammar feedback, examples drawn from physics/neuroscience/AI. Keep that persona when editing prompts.
