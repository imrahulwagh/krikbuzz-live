import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
interface Speech {
  lang: string;
  start(): void;
  abort(): void;
  onresult: (event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: () => void;
  onend: () => void;
}
type Engine = new () => Speech;
const browser = window as Window & {
  SpeechRecognition?: Engine;
  webkitSpeechRecognition?: Engine;
};
export function Voice({ fill }: { fill: (s: string) => void }) {
  const Engine = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const ref = useRef<Speech | null>(null);
  const [state, set] = useState("");
  useEffect(() => () => ref.current?.abort(), []);
  if (!Engine) return null;
  function listen() {
    if (ref.current) {
      ref.current.abort();
      return;
    }
    function fail() {
      ref.current = null;
      set("Voice unavailable. Type your question instead.");
    }
    try {
      const mic = new Engine!();
      ref.current = mic;
      mic.lang = "en-IN";
      mic.onresult = (e) => {
        const text = e.results[0]?.[0]?.transcript?.trim();
        if (text) {
          fill(text.slice(0, 200));
          set("Review your question and tap Ask.");
        }
      };
      mic.onerror = fail;
      mic.onend = () => {
        ref.current = null;
        set((s) => (s === "Listening…" ? "" : s));
      };
      set("Listening…");
      mic.start();
    } catch {
      fail();
    }
  }
  return (
    <>
      <button type="button" onClick={listen}>
        <Mic size={16} />
        {state === "Listening…" ? "Stop listening" : "Voice question"}
      </button>
      <small role="status">
        {state || "Your browser may process speech online."}
      </small>
    </>
  );
}
