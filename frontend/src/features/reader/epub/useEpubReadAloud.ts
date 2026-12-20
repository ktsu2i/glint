import { useEffect, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { View } from "foliate-js/view.js";
import { startSpeech, type useReadAloud } from "../common/speech";
import { rangeSpeechText } from "./epubContent";

export function useEpubReadAloud({
  readAloud: { supported, voices, preferences, active, setActive },
  view,
  pageCFI,
  pageRangeRef,
}: {
  readAloud: ReturnType<typeof useReadAloud>;
  view: View | null;
  pageCFI: string;
  pageRangeRef: RefObject<Range | null>;
}) {
  const { i18n } = useTranslation();

  useEffect(() => {
    if (!supported || !active || !view || !pageCFI) {
      return;
    }
    const readOn = () => {
      if (view.renderer?.atEnd === true) {
        setActive(false);
        return;
      }
      view.next().catch(() => setActive(false));
    };
    const range = pageRangeRef.current;
    const text = range ? rangeSpeechText(range) : "";
    if (!text) {
      readOn();
      return;
    }
    // Stopping does not count as the end, so it never turns the page.
    return startSpeech(text, i18n.language, voices, preferences, {
      onEnd: readOn,
      onError: () => setActive(false),
    });
  }, [
    active,
    i18n.language,
    pageCFI,
    pageRangeRef,
    preferences,
    setActive,
    supported,
    view,
    voices,
  ]);
}
