import { renderHook, waitFor } from "@testing-library/react";
import type { View } from "foliate-js/view.js";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import { stubSpeech } from "../../../test/speech";
import { useEpubReadAloud } from "./useEpubReadAloud";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

function rangeOf(text: string) {
  const node = document.createElement("p");
  node.textContent = text;
  const range = document.createRange();
  range.selectNodeContents(node);
  return range;
}

function renderReadAloud(text: string, view: { atEnd?: boolean; next?: () => Promise<void> }) {
  const synth = stubSpeech();
  const setActive = vi.fn();
  const next = vi.fn(view.next ?? (async () => {}));
  const foliate = { renderer: { atEnd: view.atEnd }, next } as unknown as View;
  const hook = renderHook(
    () =>
      useEpubReadAloud({
        readAloud: {
          supported: true,
          voices: [],
          preferences: { voice: "", japaneseVoice: "", rate: 1 },
          active: true,
          setActive,
          toggle: vi.fn(),
        },
        view: foliate,
        pageCFI: "epubcfi(/6/2)",
        pageRangeRef: { current: text ? rangeOf(text) : null },
      }),
    { wrapper },
  );
  const utterance = () => synth.speak.mock.calls.at(-1)?.[0];
  return { ...hook, synth, setActive, next, utterance };
}

describe("useEpubReadAloud", () => {
  it("turns past a page without text", () => {
    const { next, synth } = renderReadAloud("", {});

    expect(next).toHaveBeenCalled();
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("stops at the end of the book or when the page cannot turn", async () => {
    const atEnd = renderReadAloud("", { atEnd: true });
    expect(atEnd.setActive).toHaveBeenCalledWith(false);
    expect(atEnd.next).not.toHaveBeenCalled();

    const stuck = renderReadAloud("", { next: () => Promise.reject(new Error("no next page")) });
    await waitFor(() => expect(stuck.setActive).toHaveBeenCalledWith(false));
  });

  it("reads the page, turns it afterwards, and stops on an error", () => {
    const { next, setActive, utterance } = renderReadAloud("Page text", {});
    expect(utterance()?.text).toBe("Page text");

    utterance()?.dispatchEvent(new Event("end"));
    expect(next).toHaveBeenCalled();

    utterance()?.dispatchEvent(new Event("error"));
    expect(setActive).toHaveBeenCalledWith(false);
  });

  it("does nothing once reading was cancelled", () => {
    const { next, setActive, unmount, utterance } = renderReadAloud("Page text", {});
    const spoken = utterance();
    unmount();

    spoken?.dispatchEvent(new Event("end"));
    spoken?.dispatchEvent(new Event("error"));

    expect(next).not.toHaveBeenCalled();
    expect(setActive).not.toHaveBeenCalled();
  });
});
