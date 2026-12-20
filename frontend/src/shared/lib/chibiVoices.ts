/** The Japanese voices Glint ships with chibi-tts, saved as the read aloud voice by their id. */
export const chibiVoices = [
  { id: "glint:chibi:mio", name: "Mio", voice: "mio" },
  { id: "glint:chibi:yamato", name: "Yamato", voice: "yamato" },
] as const;

/**
 * chibi-tts's name for a saved voice id, or null when the voice is one of the system's. The
 * automatic choice (an empty id) reads Japanese with Glint's first voice.
 */
export function chibiVoiceOf(id: string): string | null {
  if (id === "") {
    return chibiVoices[0].voice;
  }
  return chibiVoices.find((entry) => entry.id === id)?.voice ?? null;
}
