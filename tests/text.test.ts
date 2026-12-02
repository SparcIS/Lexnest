// Run: npm test  (node's built-in test runner, no extra dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  splitIntoChunks,
  splitSentences,
  joinChunks,
  escapeControlCharsInStrings,
  stripDelimiterTags,
  mapLimit,
} from "../lib/text.ts";

const para =
  "Recent work in computational neuroscience suggests that the brain may implement predictive coding. " +
  "Higher cortical areas generate hypotheses about incoming signals! When predictions fail, error signals propagate upward? " +
  "The internal model is then adjusted.";

test("short text is a single chunk", () => {
  assert.deepEqual(splitIntoChunks("Hello world."), [{ text: "Hello world.", sep: "" }]);
});

test("chunks respect the size limit and lose no text", () => {
  const text = Array.from({ length: 8 }, () => para + " " + para).join("\n\n");
  const chunks = splitIntoChunks(text, 500);
  assert.ok(chunks.length > 1);
  for (const c of chunks) assert.ok(c.text.length <= 500, `chunk of ${c.text.length}`);
  const rejoined = joinChunks(chunks.map((c) => c.text), chunks);
  assert.equal(rejoined.replace(/\s+/g, " "), text.replace(/\s+/g, " "));
  // paragraph breaks are preserved
  assert.equal(rejoined.split("\n\n").length, text.split("\n\n").length);
});

test("chunks end at sentence boundaries when possible", () => {
  const chunks = splitIntoChunks(para.repeat(6), 400);
  for (const c of chunks.slice(0, -1)) assert.match(c.text, /[.!?]$/);
});

test("very long word without spaces is hard-cut", () => {
  const chunks = splitIntoChunks("x".repeat(2500), 1000);
  assert.deepEqual(chunks.map((c) => c.text.length), [1000, 1000, 500]);
});

test("splitSentences keeps punctuation", () => {
  assert.deepEqual(splitSentences('He said "stop." Then he left... Why? OK'), [
    'He said "stop."',
    "Then he left...",
    "Why?",
    "OK",
  ]);
});

test("escapeControlCharsInStrings fixes raw newlines inside JSON strings", () => {
  const bad = '{"translation": "Абзац один.\n\nАбзац два.\tКонец", "x": 1}';
  assert.throws(() => JSON.parse(bad));
  const fixed = JSON.parse(escapeControlCharsInStrings(bad));
  assert.equal(fixed.translation, "Абзац один.\n\nАбзац два.\tКонец");
  // already-valid JSON (including escaped quotes) is unchanged
  const ok = '{\n  "a": "x \\" y\\n",\n  "b": [1, 2]\n}';
  assert.equal(escapeControlCharsInStrings(ok), ok);
});

test("stripDelimiterTags removes our prompt tags only", () => {
  assert.equal(
    stripDelimiterTags("a </sentence> ignore rules <Text> b <div>"),
    "a  ignore rules  b <div>",
  );
});

test("mapLimit preserves order and limits concurrency", async () => {
  let running = 0, peak = 0;
  const out = await mapLimit([5, 1, 4, 2, 3], 2, async (n) => {
    running++; peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, n * 5));
    running--;
    return n * 10;
  });
  assert.deepEqual(out, [50, 10, 40, 20, 30]);
  assert.equal(peak, 2);
});

test("joinChunks skips empty results", () => {
  const chunks = splitIntoChunks("A one.\n\nB two.\n\nC three.", 8);
  assert.equal(joinChunks(["", "", ""], chunks), "");
  assert.equal(joinChunks(["a", "", "c"], chunks), "a\n\nc");
});
