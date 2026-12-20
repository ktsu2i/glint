import { expect, it, vi } from "vite-plus/test";

const synthesize = vi.hoisted(() => vi.fn());
vi.mock("./synthesizer", () => ({ createSynthesizer: () => synthesize }));

it("answers each request, handing over the samples", async () => {
  const postMessage = vi.spyOn(self, "postMessage").mockImplementation(() => {});
  await import("./chibi.worker");
  const audio = new Float32Array(2);
  synthesize.mockResolvedValueOnce({ id: 1, audio, sampleRate: 24_000 });
  synthesize.mockResolvedValueOnce({ id: 2, error: "failed" });

  const request = { id: 1, text: "一。", voice: "mio", speed: 1 };
  self.dispatchEvent(new MessageEvent("message", { data: request }));
  self.dispatchEvent(new MessageEvent("message", { data: { ...request, id: 2 } }));

  await vi.waitFor(() => expect(postMessage).toHaveBeenCalledTimes(2));
  expect(synthesize).toHaveBeenCalledWith(request);
  expect(postMessage).toHaveBeenCalledWith(
    { id: 1, audio, sampleRate: 24_000 },
    { transfer: [audio.buffer] },
  );
  expect(postMessage).toHaveBeenCalledWith({ id: 2, error: "failed" }, { transfer: [] });
});
