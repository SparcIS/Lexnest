// app/api/potd/route.ts — phrase of the day.
// Called at most once per user per day (client caches in localStorage).

import { complete, parseJsonReply } from "@/lib/llm";

const SYSTEM = `Return ONLY valid JSON: {"phrase":"...","meaning":"...","examples":["...","..."]}.
phrase: a well-known English idiom or fixed expression.
meaning: ONE clear B1 sentence.
examples: 2 short natural sentences using the phrase.
No markdown. No code fences.`;

export async function POST(req: Request) {
  const { history } = await req.json().catch(() => ({}));
  const avoid =
    Array.isArray(history) && history.length
      ? `Avoid these recent: ${history.slice(0, 30).join(", ")}.`
      : "Pick any well-known idiom.";

  try {
    const raw = await complete({
      system: SYSTEM,
      messages: [{ role: "user", content: avoid }],
      maxTokens: 300,
      json: true,
    });
    const parsed = parseJsonReply(
      raw,
      "Couldn't fetch a phrase of the day — please try again.",
    );

    return Response.json({
      phrase: String(parsed.phrase || "").trim(),
      meaning: String(parsed.meaning || "").trim(),
      examples: Array.isArray(parsed.examples) ? parsed.examples.slice(0, 2) : [],
      date: new Date().toISOString().slice(0, 10),
    });
  } catch (err) {
    console.error("[potd]", err);
    const message = err instanceof Error ? err.message : "potd failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
