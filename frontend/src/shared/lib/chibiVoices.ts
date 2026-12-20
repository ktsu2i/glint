/** The Japanese voices Glint ships with chibi-tts, saved as the read aloud voice by their id. */
export const chibiVoices = [
  { id: "glint:chibi:mio", name: "Mio", voice: "mio" },
  { id: "glint:chibi:yamato", name: "Yamato", voice: "yamato" },
] as const;

/** chibi-tts's name for a saved voice id, or null when the voice is one of the system's. */
export function chibiVoiceOf(id: string): string | null {
  return chibiVoices.find((entry) => entry.id === id)?.voice ?? null;
}

/** Whether a voice reads Japanese, by its BCP 47 language tag. */
export function isJapaneseVoice(voice: SpeechSynthesisVoice): boolean {
  return voice.lang.toLowerCase().startsWith("ja");
}
