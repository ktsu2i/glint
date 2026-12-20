import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { ChibiRequest, ChibiResponse } from "./protocol";

const workers: FakeWorker[] = [];

class FakeWorker extends EventTarget {
  posted: ChibiRequest[] = [];
  constructor() {
    super();
    workers.push(this);
  }
  postMessage(request: ChibiRequest) {
    this.posted.push(request);
  }
  answer(response: ChibiResponse) {
    this.dispatchEvent(new MessageEvent("message", { data: response }));
  }
}

class FakeSource extends EventTarget {
  buffer: { duration: number } | null = null;
  start = vi.fn();
  stop = vi.fn();
  connect = vi.fn();
}

const audio = vi.hoisted(() => ({ sources: [] as FakeSource[], currentTime: 0, resume: vi.fn() }));

const FakeAudioContext = class {
  destination = {};
  get currentTime() {
    return audio.currentTime;
  }
  resume = audio.resume;
  createBuffer(_channels: number, length: number, sampleRate: number) {
    return { duration: length / sampleRate, getChannelData: () => new Float32Array(length) };
  }
  createBufferSource() {
    const source = new FakeSource();
    audio.sources.push(source);
    return source;
  }
};

import { speakWithChibi, splitSentences } from "./player";

function handlers() {
  return { onEnd: vi.fn(), onError: vi.fn() };
}

function worker() {
  const [only] = workers;
  if (!only) {
    throw new Error("no worker");
  }
  return only;
}

function samples(length: number) {
  return new Float32Array(length);
}

beforeEach(() => {
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("Worker", FakeWorker);
  audio.sources = [];
  audio.currentTime = 0;
  if (workers[0]) {
    workers[0].posted = [];
  }
});

describe("splitSentences", () => {
  it("splits after final marks and line breaks and drops blank parts", () => {
    expect(splitSentences("晴れた。歩いた！どこ？\n\n  終わり")).toEqual([
      "晴れた。",
      "歩いた！",
      "どこ？",
      "終わり",
    ]);
    expect(splitSentences("  \n ")).toEqual([]);
  });
});

describe("speakWithChibi", () => {
  it("ends at once when there is nothing to read", async () => {
    const callbacks = handlers();
    const stop = speakWithChibi(" ", { voice: "mio", speed: 1 }, callbacks);
    await Promise.resolve();

    expect(callbacks.onEnd).toHaveBeenCalledOnce();
    stop();
  });

  it("asks for each sentence and plays them one after another", () => {
    const callbacks = handlers();
    speakWithChibi("一。二。三。", { voice: "mio", speed: 1.25 }, callbacks);
    const posted = worker().posted;

    expect(posted.map((request) => [request.text, request.voice, request.speed])).toEqual([
      ["一。", "mio", 1.25],
      ["二。", "mio", 1.25],
      ["三。", "mio", 1.25],
    ]);
    expect(audio.resume).toHaveBeenCalled();

    worker().answer({ id: posted[0]!.id, audio: samples(24_000), sampleRate: 24_000 });
    audio.currentTime = 0.5;
    worker().answer({ id: posted[1]!.id, audio: samples(12_000), sampleRate: 24_000 });
    // A sentence chibi-tts reads nothing of is skipped.
    worker().answer({ id: posted[2]!.id, audio: samples(0), sampleRate: 24_000 });

    expect(audio.sources.map((source) => source.start.mock.calls[0]?.[0])).toEqual([0, 1]);
    audio.sources[0]!.dispatchEvent(new Event("ended"));
    expect(callbacks.onEnd).not.toHaveBeenCalled();
    audio.sources[1]!.dispatchEvent(new Event("ended"));
    expect(callbacks.onEnd).toHaveBeenCalledOnce();
  });

  it("starts a sentence that comes late at the current time", () => {
    speakWithChibi("一。二。", { voice: "mio", speed: 1 }, handlers());
    const [first, second] = worker().posted;

    worker().answer({ id: first!.id, audio: samples(2400), sampleRate: 24_000 });
    audio.currentTime = 3;
    worker().answer({ id: second!.id, audio: samples(2400), sampleRate: 24_000 });

    expect(audio.sources[1]!.start).toHaveBeenCalledWith(3);
  });

  it("ends when the last sentence is empty and the ones before were played", () => {
    const callbacks = handlers();
    speakWithChibi("一。二。", { voice: "mio", speed: 1 }, callbacks);
    const [first, second] = worker().posted;

    worker().answer({ id: first!.id, audio: samples(2400), sampleRate: 24_000 });
    audio.sources[0]!.dispatchEvent(new Event("ended"));
    worker().answer({ id: second!.id, audio: samples(0), sampleRate: 24_000 });

    expect(callbacks.onEnd).toHaveBeenCalledOnce();
  });

  it("stops playing and ignores later answers once stopped", () => {
    const callbacks = handlers();
    const stop = speakWithChibi("一。二。", { voice: "mio", speed: 1 }, callbacks);
    const [first, second] = worker().posted;
    worker().answer({ id: first!.id, audio: samples(2400), sampleRate: 24_000 });

    stop();
    worker().answer({ id: second!.id, audio: samples(2400), sampleRate: 24_000 });

    expect(audio.sources).toHaveLength(1);
    expect(audio.sources[0]!.stop).toHaveBeenCalled();
    audio.sources[0]!.dispatchEvent(new Event("ended"));
    expect(callbacks.onEnd).not.toHaveBeenCalled();
  });

  it("ignores answers to other requests and stops on an error", () => {
    const callbacks = handlers();
    speakWithChibi("一。", { voice: "mio", speed: 1 }, callbacks);
    const [request] = worker().posted;

    worker().answer({ id: -1, audio: samples(2400), sampleRate: 24_000 });
    expect(audio.sources).toHaveLength(0);

    worker().answer({ id: request!.id, error: "load failed" });
    expect(callbacks.onError).toHaveBeenCalledOnce();
    worker().answer({ id: request!.id, audio: samples(2400), sampleRate: 24_000 });
    expect(audio.sources).toHaveLength(0);
  });
});
