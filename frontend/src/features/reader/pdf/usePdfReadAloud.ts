import { useEffect, type Dispatch, type SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { startSpeech, type useReadAloud } from "../common/speech";
import type { ReadableText } from "./usePdfPageRender";

export function usePdfReadAloud({
  readAloud: { supported, voices, preferences, active, setActive },
  document,
  pageNumber,
  readableText,
  setPageNumber,
}: {
  readAloud: ReturnType<typeof useReadAloud>;
  document: PDFDocumentProxy | null;
  pageNumber: number;
  readableText: ReadableText;
  setPageNumber: Dispatch<SetStateAction<number>>;
}) {
  const { i18n } = useTranslation();
  useEffect(() => {
    if (!supported || !active || !document) {
      return;
    }
    if (readableText.pageNumber !== pageNumber || readableText.text.trim() === "") {
      return;
    }
    const numPages = document.numPages;
    return startSpeech(readableText.text, i18n.language, voices, preferences, {
      onEnd: () => {
        if (pageNumber >= numPages) {
          setActive(false);
          return;
        }
        setPageNumber((current) => Math.min(numPages, current + 1));
      },
      onError: () => setActive(false),
    });
  }, [
    active,
    document,
    i18n.language,
    pageNumber,
    preferences,
    readableText,
    setActive,
    setPageNumber,
    supported,
    voices,
  ]);
}
