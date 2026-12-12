import { useCallback, useEffect, useRef } from "react";

/**
 * A single timeout that starting again replaces, and that is cleared when the component
 * unmounts. `start` and `clear` keep their identity across renders.
 */
export function useTimeout() {
  const timer = useRef<number | undefined>(undefined);

  const clear = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }, []);

  const start = useCallback((callback: () => void, delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(callback, delay);
  }, []);

  useEffect(() => clear, [clear]);

  return { start, clear };
}
