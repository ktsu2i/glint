import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import {
  createUtterance,
  detectUtteranceLang,
  pickVoiceForLang,
  useReadAloud,
  useSpeechVoices,
} from "./speech";
import { stubSpeech } from "../../../test/speech";

function voice(lang: string) {
  return { lang } as SpeechSynthesisVoice;
}

describe("detectUtteranceLang", () => {
  it("reads Japanese text in Japanese, and other text in the language of the app", () => {
    expect(detectUtteranceLang("日本語", "en")).toBe("ja-JP");
    expect(detectUtteranceLang("text", "ja")).toBe("ja-JP");
    expect(detectUtteranceLang("text", "en")).toBe("en-US");
  });
});

describe("pickVoiceForLang", () => {
  it("prefers the exact language, then any voice of the same language", () => {
    const british = voice("en-GB");
    const american = voice("en-US");

    expect(pickVoiceForLang([british, american], "en-US")).toBe(american);
    expect(pickVoiceForLang([british], "en-US")).toBe(british);
    expect(pickVoiceForLang([british], "ja-JP")).toBeNull();
    expect(pickVoiceForLang([], "en-US")).toBeNull();
  });
});

describe("createUtterance", () => {
  it("uses a matching voice when there is one", () => {
    stubSpeech();
    const japanese = voice("ja-JP");

    expect(createUtterance("日本語", "en", [japanese])).toMatchObject({
      lang: "ja-JP",
      voice: japanese,
    });
    expect(createUtterance("text", "en", [japanese])).toMatchObject({
      lang: "en-US",
      voice: null,
    });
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

describe("useReadAloud", () => {
  it("starts and stops reading, and stops when unmounted", () => {
    const synth = stubSpeech();
    const { result, unmount } = renderHook(() => useReadAloud());
    expect(result.current.supported).toBe(true);

    act(() => result.current.toggle());
    expect(result.current.active).toBe(true);
    act(() => result.current.toggle());
    expect(result.current.active).toBe(false);
    expect(synth.cancel).toHaveBeenCalledOnce();

    unmount();
    expect(synth.cancel).toHaveBeenCalledTimes(2);
  });

  it("does nothing where speech is not supported", () => {
    Reflect.deleteProperty(window, "speechSynthesis");
    const { result } = renderHook(() => useReadAloud());

    act(() => result.current.toggle());

    expect(result.current.supported).toBe(false);
    expect(result.current.active).toBe(false);
  });
});
