import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const runtime = vi.hoisted(() => ({ loadSpeaker: vi.fn(), loadReader: vi.fn() }));
vi.mock("chibi-runtime/tts", () => ({ load: runtime.loadSpeaker }));
vi.mock("chibi-runtime/yomi", () => ({ load: runtime.loadReader }));

import { createSynthesizer } from "./synthesizer";

function speaker(speak: () => { audio: Float32Array; sampleRate: number }) {
  return { sampleRate: 24_000, speak: vi.fn(speak) };
}

const voice = { audio: new Float32Array([0.1, 0.2]), sampleRate: 24_000 };

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("createSynthesizer", () => {
  it("loads the shipped model files once and speaks each sentence", async () => {
    const loaded = speaker(() => voice);
    const reader = { read_layer1: vi.fn() };
    runtime.loadReader.mockResolvedValue(reader);
    runtime.loadSpeaker.mockResolvedValue(loaded);
    const fetchFile = vi.fn(
      async (url: string) => new Response(url.endsWith(".tsv") ? "words" : "x"),
    );
    vi.stubGlobal("fetch", fetchFile);

    const synthesize = createSynthesizer();
    await expect(synthesize({ id: 1, text: "一。", voice: "mio", speed: 1.5 })).resolves.toEqual({
      id: 1,
      ...voice,
    });
    await synthesize({ id: 2, text: "二。", voice: "mio", speed: 1 });

    expect(fetchFile.mock.calls.map(([url]) => url)).toEqual([
      "/chibi/chibi-tts/chibi-tts-int4.gguf",
      "/chibi/chibi-yomi/chibi-yomi-int4.gguf",
      "/chibi/chibi-yomi/words.tsv",
    ]);
    expect(runtime.loadReader).toHaveBeenCalledWith(expect.any(Uint8Array), { words: "words" });
    expect(runtime.loadSpeaker).toHaveBeenCalledWith(expect.any(Uint8Array), { reader });
    expect(loaded.speak).toHaveBeenCalledWith("一。", { voice: "mio", speed: 1.5 });
  });

  it("reports a file it cannot fetch and tries again on the next request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    const synthesize = createSynthesizer();

    await expect(
      synthesize({ id: 1, text: "一。", voice: "mio", speed: 1 }),
    ).resolves.toMatchObject({ id: 1, error: expect.stringContaining("404") });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("x")),
    );
    runtime.loadReader.mockResolvedValue({});
    runtime.loadSpeaker.mockResolvedValue(speaker(() => voice));
    await expect(synthesize({ id: 2, text: "二。", voice: "mio", speed: 1 })).resolves.toEqual({
      id: 2,
      ...voice,
    });
  });

  it("answers a sentence it reads nothing of with silence", async () => {
    const synthesize = createSynthesizer(
      async () =>
        speaker(() => {
          throw new Error("chibi-tts reads Japanese sentences only.");
        }) as never,
    );

    await expect(synthesize({ id: 3, text: "…", voice: "mio", speed: 1 })).resolves.toEqual({
      id: 3,
      audio: new Float32Array(0),
      sampleRate: 24_000,
    });
  });
});
