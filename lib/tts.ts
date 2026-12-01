// Text-to-speech helper using the browser's built-in SpeechSynthesis API.
// Ported from the original Vite app. Runs only in the browser (Client Components).

// Preferred voices in order. First available wins. macOS ships Samantha (US),
// Moira (Irish), Alex (US), Daniel (UK), Karen (AU). "Premium"/"Enhanced"
// versions sound better if downloaded in System Settings → Spoken Content.
const VOICE_PRIORITY = [
  "Samantha (Premium)",
  "Samantha (Enhanced)",
  "Samantha",
  "Ava (Premium)",
  "Ava",
  "Allison",
  "Karen (Premium)",
  "Karen",
  "Moira (Premium)",
  "Moira",
  "Daniel (Premium)",
  "Daniel",
  "Alex",
];

let cachedVoice: SpeechSynthesisVoice | null = null;

export function pickBestVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice) return cachedVoice;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null; // not yet loaded

  for (const name of VOICE_PRIORITY) {
    const v = voices.find((v) => v.name === name);
    if (v) {
      cachedVoice = v;
      return v;
    }
  }
  // Fallback: any English voice, then anything.
  const en = voices.find((v) => v.lang && v.lang.startsWith("en"));
  cachedVoice = en ?? voices[0] ?? null;
  return cachedVoice;
}

export function speak(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const synth = window.speechSynthesis;
  const utter = new SpeechSynthesisUtterance(text);
  const voice = pickBestVoice();
  if (voice) {
    utter.voice = voice;
    utter.lang = voice.lang || "en-US";
  } else {
    utter.lang = "en-US";
  }
  utter.rate = 0.95;
  utter.pitch = 1.0;
  utter.volume = 1.0;
  synth.cancel();
  synth.speak(utter);
}
