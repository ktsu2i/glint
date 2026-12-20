import type { ChibiResponse } from "./protocol";

type Handlers = { onEnd: () => void; onError: () => void };

let worker: Worker | null = null;
let context: AudioContext | null = null;
let nextId = 0;

/** The worker and audio context, made on first use and kept for the rest of the session. */
function resources(): { worker: Worker; context: AudioContext } {
  worker ??= new Worker(new URL("./chibi.worker.ts", import.meta.url), { type: "module" });
  context ??= new AudioContext();
  return { worker, context };
}

/** Text split after each sentence's final mark or line break, without the blank parts. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[。．！？!?\n])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== "");
}

/**
 * Speaks Japanese text with a chibi-tts voice: the worker answers sentence by sentence, and each
 * is played as soon as it arrives, right after the one before. Returns a function that stops it.
 */
export function speakWithChibi(
  text: string,
  { voice, speed }: { voice: string; speed: number },
  { onEnd, onError }: Handlers,
): () => void {
  const sentences = splitSentences(text);
  if (sentences.length === 0) {
    queueMicrotask(onEnd);
    return () => {};
  }
  const { worker: speaker, context: audio } = resources();
  const ids = sentences.map(() => ++nextId);
  const sources: AudioBufferSourceNode[] = [];
  let received = 0;
  let playing = 0;
  let startAt = 0;
  let stopped = false;

  const stop = () => {
    stopped = true;
    speaker.removeEventListener("message", onMessage);
    for (const source of sources) {
      source.removeEventListener("ended", onSourceEnded);
      source.stop();
    }
  };

  // Ends once every sentence has come back and the last one has been played.
  const endWhenDone = () => {
    if (received === ids.length && playing === 0) {
      stop();
      onEnd();
    }
  };

  function onSourceEnded() {
    playing -= 1;
    endWhenDone();
  }

  function play(samples: Float32Array, sampleRate: number) {
    const buffer = audio.createBuffer(1, samples.length, sampleRate);
    buffer.getChannelData(0).set(samples);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.addEventListener("ended", onSourceEnded);
    startAt = Math.max(startAt, audio.currentTime);
    source.start(startAt);
    startAt += buffer.duration;
    playing += 1;
    sources.push(source);
  }

  function onMessage(event: MessageEvent<ChibiResponse>) {
    const response = event.data;
    if (stopped || !ids.includes(response.id)) {
      return;
    }
    if ("error" in response) {
      stop();
      onError();
      return;
    }
    received += 1;
    if (response.audio.length > 0) {
      play(response.audio, response.sampleRate);
    }
    endWhenDone();
  }

  speaker.addEventListener("message", onMessage);
  void audio.resume();
  sentences.forEach((sentence, index) => {
    speaker.postMessage({ id: ids[index], text: sentence, voice, speed }, { transfer: [] });
  });
  return stop;
}
