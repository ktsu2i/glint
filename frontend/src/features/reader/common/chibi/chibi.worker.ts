import type { ChibiRequest } from "./protocol";
import { createSynthesizer } from "./synthesizer";

const synthesize = createSynthesizer();

async function answer(request: ChibiRequest) {
  const response = await synthesize(request);
  self.postMessage(response, { transfer: "audio" in response ? [response.audio.buffer] : [] });
}

// The first requests wait on the same load and resume in the order they came, so sentences are
// answered in order.
self.addEventListener("message", (event: MessageEvent<ChibiRequest>) => {
  void answer(event.data);
});
