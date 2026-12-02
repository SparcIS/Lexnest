# Changelog

## 0.2.0 — 2026-12-02

First release under the **Lexnest** name.

### Translation
- **Long texts are translated completely** (up to 20,000 characters). Text is
  split at paragraph/sentence boundaries, translated piece by piece in
  parallel and stitched back with the original paragraph breaks. Before, any
  text longer than a few sentences failed with "Couldn't analyze that sentence".
- Cut-off model replies are detected and re-translated in smaller pieces
  instead of failing.
- **TranslateGemma support** (`OLLAMA_TRANSLATE_MODEL=translategemma:latest`):
  translation goes to the dedicated translation model, word analysis to the
  general model. With only translategemma installed, translation still works
  and the other features explain what to install.
- Ollama always gets a large enough context window (it used to drop the
  system prompt on long input).
- Grammar check no longer fails on long paragraphs.

### Interface
- Multi-line input: paste whole texts, Shift+Enter for a new line.
- Dark theme: text in input fields is readable (it was white on white).
- Lexnest branding, favicon; the analyzed text stays visible even if you edit
  the search box.

### Security
- Next.js 15.5.29 and patched dependencies (`npm audit`: 0 vulnerabilities,
  was 1 critical + 4 high).
- API protected against cross-site requests (CSRF), oversized input, request
  floods (rate limit) and prompt injection via phrase history; internal error
  details are no longer shown to users.
- Security headers: Content-Security-Policy, X-Frame-Options, nosniff,
  Referrer-Policy, Permissions-Policy.

### Developer
- `npm test` — unit tests for text splitting / JSON repair.

## 0.1.0

Initial version (as Lexiq).
