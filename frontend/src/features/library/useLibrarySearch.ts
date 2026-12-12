import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { searchLibrary, type LibrarySearchHit } from "./api";
import type { LibrarySearchStatus } from "./LibrarySearch";
import { errorMessage } from "../../shared/i18n/error";
import { useTimeout } from "../../shared/lib/useTimeout";

const LIBRARY_SEARCH_DEBOUNCE_MS = 250;

export function useLibrarySearch(active: boolean) {
  const { t } = useTranslation();
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LibrarySearchHit[]>([]);
  const [status, setStatus] = useState<LibrarySearchStatus>("idle");
  const [error, setError] = useState("");
  const requestRef = useRef(0);
  const { start: debounce, clear: cancelPending } = useTimeout();

  const run = useCallback(
    async (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) {
        return;
      }
      const request = requestRef.current + 1;
      requestRef.current = request;
      setQuery(trimmed);
      setStatus("loading");
      setError("");
      try {
        const hits = await searchLibrary(trimmed);
        if (requestRef.current !== request) {
          return;
        }
        setResults(hits);
        setStatus("ready");
      } catch (reason) {
        if (requestRef.current !== request) {
          return;
        }
        setResults([]);
        setStatus("error");
        setError(errorMessage(reason, t("error.searchLibrary")));
      }
    },
    [t],
  );

  const submit = useCallback(() => {
    cancelPending();
    return run(input);
  }, [cancelPending, run, input]);

  const clear = useCallback(() => {
    cancelPending();
    requestRef.current += 1;
    setInput("");
    setQuery("");
    setResults([]);
    setStatus("idle");
    setError("");
  }, [cancelPending]);

  // Searches once typing pauses, while the search is open.
  const changeInput = useCallback(
    (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) {
        clear();
      }
      setInput(value);
      if (active && trimmed && trimmed !== query) {
        debounce(() => void run(trimmed), LIBRARY_SEARCH_DEBOUNCE_MS);
      } else {
        cancelPending();
      }
    },
    [active, cancelPending, clear, debounce, query, run],
  );

  return { input, query, results, status, error, changeInput, submit, clear };
}

export type LibrarySearch = ReturnType<typeof useLibrarySearch>;
