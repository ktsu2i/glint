import { load as loadSpeaker } from "chibi-runtime/tts";
import { load as loadReader } from "chibi-runtime/yomi";
import { chibiModelFiles, type ChibiRequest, type ChibiResponse } from "./protocol";

type Speaker = Awaited<ReturnType<typeof loadSpeaker>>;

async function fetchFile(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: ${response.status}`);
  }
  return response;
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  return new Uint8Array(await (await fetchFile(url)).arrayBuffer());
}

/**
 * Loads chibi-yomi and chibi-tts from the files Glint ships, never from Hugging Face: the bytes
 * are passed to the loaders, which then fetch nothing themselves.
 */
async function loadLocalSpeaker(): Promise<Speaker> {
  const [tts, yomi, words] = await Promise.all([
    fetchBytes(chibiModelFiles.tts),
    fetchBytes(chibiModelFiles.yomi),
    fetchFile(chibiModelFiles.words).then((response) => response.text()),
  ]);
  const reader = await loadReader(yomi, { words });
  return loadSpeaker(tts, { reader });
}

/** Answers each request in turn, loading the voice once on the first one. */
export function createSynthesizer(load: () => Promise<Speaker> = loadLocalSpeaker) {
  let speaker: Promise<Speaker> | null = null;
  return async (request: ChibiRequest): Promise<ChibiResponse> => {
    speaker ??= load();
    let loaded: Speaker;
    try {
      loaded = await speaker;
    } catch (error) {
      speaker = null;
      return { id: request.id, error: String(error) };
    }
    try {
      const { audio, sampleRate } = loaded.speak(request.text, {
        voice: request.voice,
        speed: request.speed,
      });
      return { id: request.id, audio, sampleRate };
    } catch {
      // chibi-tts throws for a sentence it reads nothing of, such as one with no Japanese.
      return { id: request.id, audio: new Float32Array(0), sampleRate: loaded.sampleRate };
    }
  };
}
