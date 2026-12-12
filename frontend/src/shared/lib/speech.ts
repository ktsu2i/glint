import { useSyncExternalStore } from "react";

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** The voices the system offers; they can arrive after the page loads. */
const noVoices: SpeechSynthesisVoice[] = [];

// getVoices returns a new list on every call, so the list is kept until the voices change.
let voices: SpeechSynthesisVoice[] | null = null;

function followVoices(onChange: () => void): () => void {
  const synth = window.speechSynthesis;
  const update = () => {
    voices = synth.getVoices();
    onChange();
  };
  synth.addEventListener("voiceschanged", update);
  return () => {
    synth.removeEventListener("voiceschanged", update);
    voices = null;
  };
}

function currentVoices(): SpeechSynthesisVoice[] {
  voices ??= window.speechSynthesis.getVoices();
  return voices;
}

function followNothing(): () => void {
  return () => {};
}

function noVoicesOffered(): SpeechSynthesisVoice[] {
  return noVoices;
}

export function useSpeechVoices(supported: boolean): SpeechSynthesisVoice[] {
  return useSyncExternalStore(
    supported ? followVoices : followNothing,
    supported ? currentVoices : noVoicesOffered,
  );
}
