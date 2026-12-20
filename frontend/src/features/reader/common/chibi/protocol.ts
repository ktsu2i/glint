/** A sentence for the chibi worker to speak. */
export type ChibiRequest = { id: number; text: string; voice: string; speed: number };

/**
 * The worker's answer to a request: the sentence's samples (empty when chibi-tts reads none of
 * it), or an error when the voice could not be loaded.
 */
export type ChibiResponse =
  | { id: number; audio: Float32Array; sampleRate: number }
  | { id: number; error: string };

/** Where Glint serves the model files, laid out by scripts/fetch-chibi-models.mjs. */
export const chibiModelFiles = {
  tts: "/chibi/chibi-tts/chibi-tts-int4.gguf",
  yomi: "/chibi/chibi-yomi/chibi-yomi-int4.gguf",
  words: "/chibi/chibi-yomi/words.tsv",
};
