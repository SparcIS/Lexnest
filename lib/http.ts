// lib/http.ts — shared request hardening for the API Route Handlers.
//
// Every /api/* route calls `readGuardedJson(req)` first. It rejects:
//   - cross-site requests (another website making the user's browser call
//     our API and spend their API credits / local GPU) — CSRF,
//   - non-JSON bodies (text/plain "simple requests" skip CORS preflight),
//   - oversized bodies (read with a hard byte cap, not buffered unbounded),
//   - clients over the per-IP rate limit.
// and returns either the parsed body or a ready-made error Response.

import { LlmUserError } from "./llm";

const MAX_BODY_BYTES = 128 * 1024; // 128 KB — the largest legit body is ~20k chars

// Simple in-memory fixed-window rate limiter (per server process). Good enough
// for a local / single-instance app; use a shared store if you scale out.
const RATE_LIMIT = Number(process.env.RATE_LIMIT_PER_MINUTE) || 60;
const WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; reset: number }>();

function clientKey(req: Request): string {
  // Only trust proxy headers when explicitly told we're behind a proxy.
  if (process.env.TRUST_PROXY === "1") {
    const fwd = req.headers.get("x-forwarded-for");
    if (fwd) return fwd.split(",")[0].trim();
    const real = req.headers.get("x-real-ip");
    if (real) return real;
  }
  return "local";
}

function rateLimited(key: string): number | null {
  const now = Date.now();
  if (hits.size > 10_000) {
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }
  const entry = hits.get(key);
  if (!entry || entry.reset <= now) {
    hits.set(key, { count: 1, reset: now + WINDOW_MS });
    return null;
  }
  entry.count++;
  return entry.count > RATE_LIMIT ? Math.ceil((entry.reset - now) / 1000) : null;
}

function isCrossSite(req: Request): boolean {
  // Modern browsers send Sec-Fetch-Site on every fetch.
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return true;
  // Fallback for older browsers: compare Origin with Host.
  const origin = req.headers.get("origin");
  if (origin) {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    try {
      if (!host || new URL(origin).host !== host) return true;
    } catch {
      return true;
    }
  }
  return false; // non-browser clients (curl, scripts) send neither header
}

function error(status: number, message: string, headers?: HeadersInit) {
  return Response.json({ error: message }, { status, headers });
}

export type Guarded<T> = { ok: true; body: T } | { ok: false; response: Response };

/** Validate the request and parse its JSON body (an object), or return an error Response. */
export async function readGuardedJson(
  req: Request,
): Promise<Guarded<Record<string, unknown>>> {
  if (isCrossSite(req)) {
    return { ok: false, response: error(403, "Cross-site requests are not allowed.") };
  }
  const type = req.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) {
    return { ok: false, response: error(415, "Content-Type must be application/json.") };
  }
  const retryAfter = rateLimited(clientKey(req));
  if (retryAfter !== null) {
    return {
      ok: false,
      response: error(429, "Too many requests — please wait a moment.", {
        "Retry-After": String(retryAfter),
      }),
    };
  }
  const declared = Number(req.headers.get("content-length"));
  if (declared > MAX_BODY_BYTES) {
    return { ok: false, response: error(413, "Request is too large.") };
  }

  // Read with a hard cap even if Content-Length is missing or wrong.
  let raw = "";
  if (req.body) {
    const reader = req.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return { ok: false, response: error(413, "Request is too large.") };
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  }

  try {
    const body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return { ok: true, body };
  } catch {
    return { ok: false, response: error(400, "Invalid JSON body.") };
  }
}

/**
 * Turn any error into a message that is safe to show in the UI. Only errors
 * we created for users (LlmUserError) keep their text; provider/network
 * errors (API keys, URLs, stack details) are logged server-side only.
 */
export function publicErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof LlmUserError) return err.message;
  return fallback;
}
