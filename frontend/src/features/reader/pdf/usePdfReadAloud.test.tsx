import { renderHook } from "@testing-library/react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import { stubSpeech } from "../../../test/speech";
import { usePdfReadAloud } from "./usePdfReadAloud";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

const document = { numPages: 3 } as PDFDocumentProxy;

function renderReadAloud(pageNumber: number, textPage = pageNumber) {
  const synth = stubSpeech();
  const setActive = vi.fn();
  const setPageNumber = vi.fn();
  const view = renderHook(
    ({ active }) =>
      usePdfReadAloud({
        readAloud: {
          supported: true,
          voices: [],
          preferences: { voice: "", japaneseVoice: "", rate: 1 },
          active,
          setActive,
          toggle: vi.fn(),
        },
        document,
        pageNumber,
        readableText: { pageNumber: textPage, text: "page text" },
        setPageNumber,
      }),
    { wrapper, initialProps: { active: true } },
  );
  const utterance = () => synth.speak.mock.calls.at(-1)?.[0];
  return { ...view, synth, setActive, setPageNumber, utterance };
}

describe("usePdfReadAloud", () => {
  it("waits for the text of the page it is on", () => {
    const { synth } = renderReadAloud(2, 1);

    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("turns to the next page after reading one", () => {
    const { setPageNumber, utterance } = renderReadAloud(1);

    utterance()?.dispatchEvent(new Event("end"));

    const turn = setPageNumber.mock.calls[0]?.[0] as (current: number) => number;
    expect(turn(1)).toBe(2);
    expect(turn(3)).toBe(3);
  });

  it("stops at the last page or on an error", () => {
    const { setActive, utterance } = renderReadAloud(3);

    utterance()?.dispatchEvent(new Event("end"));
    expect(setActive).toHaveBeenCalledWith(false);

    setActive.mockClear();
    utterance()?.dispatchEvent(new Event("error"));
    expect(setActive).toHaveBeenCalledWith(false);
  });

  it("does not turn the page when reading was stopped", () => {
    const { rerender, setPageNumber, setActive, synth, utterance } = renderReadAloud(1);
    const spoken = utterance();

    rerender({ active: false });
    spoken?.dispatchEvent(new Event("end"));

    expect(synth.cancel).toHaveBeenCalled();
    expect(setPageNumber).not.toHaveBeenCalled();
    expect(setActive).not.toHaveBeenCalled();
  });
});
