import { vi } from "vite-plus/test";

export class FakeUtterance extends EventTarget {
  text: string;
  lang = "";
  voice: SpeechSynthesisVoice | null = null;
  rate = 1;
  constructor(text: string) {
    super();
    this.text = text;
  }
}

export function stubSpeech(voices: SpeechSynthesisVoice[] = []) {
  const synth = Object.assign(new EventTarget(), {
    getVoices: vi.fn(() => voices),
    cancel: vi.fn(),
    speak: vi.fn<(utterance: FakeUtterance) => void>(),
  });
  vi.stubGlobal("speechSynthesis", synth);
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  return synth;
}
