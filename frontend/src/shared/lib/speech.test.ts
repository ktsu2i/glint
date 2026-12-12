import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { isSpeechSupported, useSpeechVoices } from "./speech";
import { stubSpeech } from "../../test/speech";

function voice(lang: string) {
  return { lang } as SpeechSynthesisVoice;
}

describe("isSpeechSupported", () => {
  it("reports whether the window can speak", () => {
    stubSpeech();
    expect(isSpeechSupported()).toBe(true);
    Reflect.deleteProperty(window, "speechSynthesis");
    expect(isSpeechSupported()).toBe(false);
  });
});

describe("useSpeechVoices", () => {
  it("follows the voices the system offers", () => {
    const voices = [voice("en-US")];
    const synth = stubSpeech([]);
    const { result, unmount } = renderHook(() => useSpeechVoices(true));
    expect(result.current).toEqual([]);

    synth.getVoices.mockReturnValue(voices);
    act(() => {
      synth.dispatchEvent(new Event("voiceschanged"));
    });
    expect(result.current).toBe(voices);
    unmount();
  });
});
