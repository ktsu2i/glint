import { useCallback, useEffect, useState } from "react";
import { isSpeechSupported, useSpeechVoices } from "../../../shared/lib/speech";
import { onReadAloudChanged } from "../../../shared/api/events";
import { getReadAloudSettings, type ReadAloudSettings } from "../../../shared/api/settings";

const defaultPreferences: ReadAloudSettings = { voice: "", rate: 1 };

export function detectUtteranceLang(text: string, fallbackUiLang: string): string {
  if (/[぀-ゟ゠-ヿ一-鿿]/.test(text)) {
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

/** The saved voice and speed, kept current when the settings change them. */
export function useReadAloudPreferences(): ReadAloudSettings {
  const [preferences, setPreferences] = useState(defaultPreferences);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const loaded = await getReadAloudSettings();
        if (active) setPreferences(loaded);
      } catch (reason) {
        console.warn("Loading the read aloud settings failed", reason);
      }
    };
    void load();
    const off = onReadAloudChanged(setPreferences);
    return () => {
      active = false;
      off();
    };
  }, []);
  return preferences;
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
