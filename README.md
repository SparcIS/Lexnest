# Lexnest

The Lexnest English‑learning app, rebuilt with the **Next.js**,
**TypeScript**, and **Tailwind CSS**.

It stays **local**: your word history and per‑word chats live in the browser's
`localStorage`. No database, no login. (The course later adds Postgres + auth —
you can learn those chapters, but Lexnest intentionally skips them.)

## Run it

```bash
npm install

# 1. Add your Anthropic API key
cp .env.example .env.local
#   then edit .env.local and paste your real sk-ant-... key

# 2. Start the dev server (frontend + API together — no `vercel dev` needed)
npm run dev
```

Open http://localhost:3000.

> The `/api/*` routes call the Anthropic API, so word lookups/chat/grammar only
> work once `ANTHROPIC_API_KEY` is set in `.env.local`. The rest of the UI loads
> without it.

## Project structure

```
app/
  layout.tsx              Root layout: fonts, <SiteHeader/>, theme, metadata
  page.tsx                "/"        — dictionary + sentence breakdown + chat
  grammar/page.tsx        "/grammar" — grammar checker
  globals.css             Tailwind entry + dark-mode variant
  api/
    lookup/route.ts       POST /api/lookup    — word definition
    breakdown/route.ts    POST /api/breakdown — sentence analysis
    chat/route.ts         POST /api/chat      — "ask about this word"
    grammar/route.ts      POST /api/grammar   — gentle correction
    potd/route.ts         POST /api/potd      — phrase of the day
components/
  SiteHeader.tsx          Nav + theme toggle (Client Component)
  SentenceBreakdown.tsx   Tabs for a broken-down sentence
  GrammarCheck.tsx        Grammar form + results
lib/
  llm.ts                  Model provider layer — Anthropic OR local Ollama
  api.ts                  Typed fetch helpers for the Route Handlers
  tts.ts                  Browser text-to-speech
  types.ts                Shared TypeScript types
```

## Switching to a local model (Qwen3 via Ollama)

Every route calls `complete()` in `lib/llm.ts`, so changing the model backend is
a config change — no route code edits.

```bash
# 1. Install a model
ollama pull qwen3:8b

# 2. In .env.local:
LLM_PROVIDER=ollama
# OLLAMA_MODEL=qwen3:8b   (default)

# 3. Restart `npm run dev`
```

Set `LLM_PROVIDER=anthropic` (the default) to go back to the cloud API. Notes on
the local path: Qwen3's "thinking" output is disabled and JSON mode is forced for
the structured endpoints (see `completeOllama` in `lib/llm.ts`), since an 8B model
needs more constraint than Claude to stay in valid JSON.

## How this maps to the course

| Course concept | Where it lives here |
|---|---|
| App Router & file-based routing | `app/page.tsx`, `app/grammar/page.tsx` |
| Root layout & `<Link>` navigation | `app/layout.tsx`, `components/SiteHeader.tsx` |
| Route Handlers (the API) | `app/api/*/route.ts` — `export async function POST(req)` |
| Server vs Client Components | pages with `"use client"` are interactive; `grammar/page.tsx` is a Server Component wrapping a Client one |
| `next/font` (no layout shift) | `Inter` in `app/layout.tsx` |
| Tailwind styling | utility classes throughout + `app/globals.css` |
| Environment variables | `ANTHROPIC_API_KEY`, read only in Route Handlers (server-side) |
| Metadata | `metadata` exports in `layout.tsx` and `grammar/page.tsx` |

### Next step you could try (from the course)
Refactor `apiGrammar`/`apiLookup` from `fetch` calls into **Server Actions** —
the pattern the course teaches for mutations. The Route Handlers here are the
simpler starting point.
