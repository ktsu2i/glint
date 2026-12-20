import { useCallback, useEffect, useState } from "react";
import { isSpeechSupported, useSpeechVoices } from "../../../shared/lib/speech";
import type { ReadAloudSettings } from "../../../shared/api/settings";
import { readAloudStore } from "../../../shared/api/settingStores";
import { useLoadedStore } from "../../../shared/lib/loadedStore";
import { chibiVoiceOf, chibiVoices } from "../../../shared/lib/chibiVoices";
import { speakWithChibi } from "./chibi/player";

const defaultPreferences: ReadAloudSettings = { voice: "", japaneseVoice: "", rate: 1 };

/** Whether the text has kana or kanji, which only Japanese text has. */
function hasJapanese(text: string): boolean {
  return /[぀-ゟ゠-ヿ一-鿿]/.test(text);
}

export function detectUtteranceLang(text: string, fallbackUiLang: string): string {
  if (hasJapanese(text)) {
    return "ja-JP";
  }
  return fallbackUiLang === "ja" ? "ja-JP" : "en-US";
}

export function pickVoiceForLang(
  voices: SpeechSynthesisVoice[],
  lang: string,
): SpeechSynthesisVoice | null {
  if (voices.length === 0) {
    return null;
  }
  const target = lang.toLowerCase();
  const prefix = target.slice(0, 2);
  const exact = voices.find((voice) => voice.lang.toLowerCase() === target);
  if (exact) {
    return exact;
  }
  const sameLanguage = voices.find((voice) => voice.lang.toLowerCase().startsWith(prefix));
  return sameLanguage ?? null;
}

/** The chosen voice, when it speaks the passage's language; otherwise the passage picks one. */
function preferredVoice(
  voices: SpeechSynthesisVoice[],
  lang: string,
  voiceURI: string,
): SpeechSynthesisVoice | null {
  const chosen = voiceURI ? voices.find((voice) => voice.voiceURI === voiceURI) : undefined;
  if (chosen?.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()) === true) {
    return chosen;
  }
  return pickVoiceForLang(voices, lang);
}

export function createUtterance(
  text: string,
  uiLanguage: string,
  voices: SpeechSynthesisVoice[],
  preferences: ReadAloudSettings = defaultPreferences,
): SpeechSynthesisUtterance {
  const lang = detectUtteranceLang(text, uiLanguage);
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = preferences.rate;
  const voice = preferredVoice(voices, lang, preferences.voice);
  if (voice) {
    utterance.voice = voice;
  }
  return utterance;
}

/**
 * The Glint voice that reads Japanese: the chosen one, or the default one unless a system voice
 * this Mac has was chosen instead.
 */
function japaneseChibiVoice(japaneseVoice: string, voices: SpeechSynthesisVoice[]): string | null {
  const chosen = chibiVoiceOf(japaneseVoice);
  if (chosen !== null) {
    return chosen;
  }
  const systemVoice = japaneseVoice !== "" && voices.some((v) => v.voiceURI === japaneseVoice);
  return systemVoice ? null : chibiVoices[0].voice;
}

/**
 * Reads text aloud and returns a function that stops it without calling `onEnd`. Text with kana
 * or kanji is read with the Japanese voice, and other text with the other voice. A Glint voice
 * goes to chibi-tts; a system voice goes to the system's speech synthesis.
 */
export function startSpeech(
  text: string,
  uiLanguage: string,
  voices: SpeechSynthesisVoice[],
  preferences: ReadAloudSettings,
  handlers: { onEnd: () => void; onError: () => void },
): () => void {
  const synth = window.speechSynthesis;
  synth.cancel();
  // Only text with kana or kanji is Japanese, even when the app speaks Japanese.
  const japanese = hasJapanese(text);
  const chibiVoice = japanese ? japaneseChibiVoice(preferences.japaneseVoice, voices) : null;
  if (chibiVoice !== null) {
    return speakWithChibi(text, { voice: chibiVoice, speed: preferences.rate }, handlers);
  }
  let stopped = false;
  const voice = japanese ? preferences.japaneseVoice : preferences.voice;
  const utterance = createUtterance(text, uiLanguage, voices, { ...preferences, voice });
  // Cancelling ends the utterance, which must not count as reaching its end.
  utterance.addEventListener("end", () => {
    if (!stopped) {
      handlers.onEnd();
    }
  });
  utterance.addEventListener("error", () => {
    if (!stopped) {
      handlers.onError();
    }
  });
  synth.speak(utterance);
  return () => {
    stopped = true;
    synth.cancel();
  };
}

/** The saved voice and speed, kept current when the settings change them. */
export function useReadAloudPreferences(): ReadAloudSettings {
  return useLoadedStore(readAloudStore).value;
}

export function useReadAloud() {
  const supported = isSpeechSupported();
  const voices = useSpeechVoices(supported);
  const preferences = useReadAloudPreferences();
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!supported) {
      return;
    }
    return () => window.speechSynthesis.cancel();
  }, [supported]);

  const toggle = useCallback(() => {
    if (!supported) {
      return;
    }
    setActive((current) => {
      if (current) {
        window.speechSynthesis.cancel();
      }
      return !current;
    });
  }, [supported]);

  return { supported, voices, preferences, active, setActive, toggle };
}
