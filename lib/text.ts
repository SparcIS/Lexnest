// lib/text.ts — pure text helpers (no imports, so they are easy to unit-test).

/**
 * Split a long text into chunks of at most `maxChars`, cutting only at natural
 * boundaries: paragraphs first, then sentences, then whitespace. Joining the
 * chunks back with their `sep` reproduces the original layout (paragraph
 * breaks are kept), so translations of the chunks can be stitched together.
 */
export interface Chunk {
  text: string;
  /** Whitespace that followed this chunk in the original ("" for the last). */
  sep: string;
}

export function splitIntoChunks(input: string, maxChars = 1200): Chunk[] {
  const text = input.replace(/\r\n?/g, "\n").trim();
  if (!text) return [];

  // 1. Paragraphs (keep the exact blank-line separators).
  const parts = text.split(/(\n\s*\n)/);
  const paragraphs: Chunk[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const p = parts[i].trim();
    if (p) paragraphs.push({ text: p, sep: parts[i + 1] ? "\n\n" : "" });
  }

  // 2. Break oversized paragraphs into sentence/word pieces.
  const pieces: Chunk[] = [];
  for (const para of paragraphs) {
    if (para.text.length <= maxChars) {
      pieces.push(para);
      continue;
    }
    const units = splitSentences(para.text).flatMap((s) =>
      s.length <= maxChars ? [s] : splitWords(s, maxChars),
    );
    units.forEach((u, idx) =>
      pieces.push({ text: u, sep: idx === units.length - 1 ? para.sep : " " }),
    );
  }

  // 3. Greedily pack pieces into chunks up to maxChars.
  const chunks: Chunk[] = [];
  let cur: Chunk | null = null;
  for (const piece of pieces) {
    if (cur && cur.text.length + cur.sep.length + piece.text.length <= maxChars) {
      cur = { text: cur.text + cur.sep + piece.text, sep: piece.sep };
    } else {
      if (cur) chunks.push(cur);
      cur = { ...piece };
    }
  }
  if (cur) chunks.push(cur);
  chunks[chunks.length - 1].sep = "";
  return chunks;
}

/** Split into sentences, keeping the terminal punctuation with each sentence. */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  // End of sentence: . ! ? … (possibly repeated), optional closing quote/bracket,
  // then whitespace. Single-line breaks are also treated as boundaries.
  const re = /[^.!?…\n]*(?:[.!?…]+["'”’)\]]*|\n|$)\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0] === "") {
      re.lastIndex++;
      if (re.lastIndex > text.length) break;
      continue;
    }
    const s = m[0].trim();
    if (s) out.push(s);
  }
  return out;
}

function splitWords(text: string, maxChars: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const word of text.split(/\s+/)) {
    if (!word) continue;
    if (cur && cur.length + 1 + word.length > maxChars) {
      out.push(cur);
      cur = word;
    } else {
      cur = cur ? cur + " " + word : word;
    }
    // A single "word" longer than maxChars (e.g. a URL) is hard-cut.
    while (cur.length > maxChars) {
      out.push(cur.slice(0, maxChars));
      cur = cur.slice(maxChars);
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Join chunk results back using the original separators. */
export function joinChunks(results: string[], chunks: Chunk[]): string {
  let out = "";
  results.forEach((r, i) => {
    const part = r.trim();
    if (!part) return; // skip empty results instead of leaving stray separators
    if (out) out += chunks[i - 1]?.sep || " ";
    out += part;
  });
  return out;
}

/**
 * Models often put literal newlines/tabs inside JSON strings (especially for
 * multi-paragraph translations), which `JSON.parse` rejects. Escape raw
 * control characters that appear inside string literals.
 */
export function escapeControlCharsInStrings(json: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of json) {
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      } else if (ch === "\n") {
        out += "\\n";
        continue;
      } else if (ch === "\r") {
        out += "\\r";
        continue;
      } else if (ch === "\t") {
        out += "\\t";
        continue;
      } else if (ch < " ") {
        out += "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0");
        continue;
      }
    } else if (ch === '"') {
      inString = true;
    }
    out += ch;
  }
  return out;
}

/**
 * Remove our own delimiter tags from user text so it can't close the
 * <text>/<sentence>/… wrapper early and smuggle in "instructions".
 */
export function stripDelimiterTags(text: string): string {
  return text.replace(/<\/?\s*(sentence|text|word|phrase|context)\s*>/gi, "");
}

/** Run async jobs with bounded concurrency, preserving order. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker()),
  );
  return results;
}
