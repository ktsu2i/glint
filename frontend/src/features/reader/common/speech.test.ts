import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const readAloud = vi.hoisted(() => ({
  get: vi.fn(),
  listeners: [] as Array<(settings: { voice: string; rate: number }) => void>,
  off: vi.fn(),
}));
vi.mock("../../../shared/api/settings", () => ({ getReadAloudSettings: readAloud.get }));
vi.mock("../../../shared/api/events", () => ({
  onReadAloudChanged: (callback: (settings: { voice: string; rate: number }) => void) => {
    readAloud.listeners.push(callback);
    return readAloud.off;
  },
}));
import { createUtterance, detectUtteranceLang, pickVoiceForLang, useReadAloud } from "./speech";
import { stubSpeech } from "../../../test/speech";

function voice(lang: string, voiceURI = lang) {
  return { lang, voiceURI } as SpeechSynthesisVoice;
}

beforeEach(() => {
  vi.clearAllMocks();
  readAloud.listeners = [];
  readAloud.get.mockResolvedValue({ voice: "", rate: 1 });
});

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
      rate: 1,
    });
  });

  it("reads with the chosen voice and speed when the voice speaks the passage's language", () => {
    stubSpeech();
    const kyoko = voice("ja-JP", "Kyoko");
    const otoya = voice("ja-JP", "Otoya");
    const samantha = voice("en-US", "Samantha");
    const preferences = { voice: "Otoya", rate: 1.25 };

    expect(createUtterance("日本語", "en", [kyoko, otoya, samantha], preferences)).toMatchObject({
      voice: otoya,
      rate: 1.25,
    });
    expect(createUtterance("text", "en", [kyoko, otoya, samantha], preferences)).toMatchObject({
      voice: samantha,
      rate: 1.25,
    });
    expect(createUtterance("日本語", "en", [kyoko], { voice: "Missing", rate: 0.8 })).toMatchObject(
      { voice: kyoko, rate: 0.8 },
    );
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

  it("follows the saved voice and speed", async () => {
    stubSpeech();
    readAloud.get.mockResolvedValue({ voice: "Kyoko", rate: 1.5 });
    const { result, unmount } = renderHook(() => useReadAloud());

    await waitFor(() => expect(result.current.preferences).toEqual({ voice: "Kyoko", rate: 1.5 }));
    act(() => readAloud.listeners.forEach((listener) => listener({ voice: "", rate: 0.8 })));
    expect(result.current.preferences).toEqual({ voice: "", rate: 0.8 });
    unmount();
    expect(readAloud.off).toHaveBeenCalledOnce();
  });

  it("keeps the defaults when the saved settings fail or arrive late", async () => {
    stubSpeech();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    readAloud.get.mockRejectedValueOnce(new Error("no settings"));
    const failed = renderHook(() => useReadAloud());
    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(failed.result.current.preferences).toEqual({ voice: "", rate: 1 });

    let answer!: (settings: { voice: string; rate: number }) => void;
    readAloud.get.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const late = renderHook(() => useReadAloud());
    late.unmount();
    answer({ voice: "Kyoko", rate: 1.5 });
    await Promise.resolve();
    expect(late.result.current.preferences).toEqual({ voice: "", rate: 1 });
  });

  it("does nothing where speech is not supported", () => {
    Reflect.deleteProperty(window, "speechSynthesis");
    const { result } = renderHook(() => useReadAloud());

    act(() => result.current.toggle());

    expect(result.current.supported).toBe(false);
    expect(result.current.active).toBe(false);
  });
});
