import { useCallback, useEffect, useRef, useState } from "react";

export const openDelayMilliseconds = 350;
export const closeDelayMilliseconds = 200;

/**
 * Opens a preview after the pointer rests on a link, and keeps it open while the pointer
 * moves from the link into the preview. Leaving both closes it.
 */
export function useLinkHover<T>() {
  const [shown, setShown] = useState<T | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  const cancel = useCallback(() => {
    window.clearTimeout(timerRef.current);
    timerRef.current = undefined;
  }, []);

  const enter = useCallback(
    (target: T) => {
      cancel();
      timerRef.current = window.setTimeout(() => setShown(target), openDelayMilliseconds);
    },
    [cancel],
  );

  const leave = useCallback(() => {
    cancel();
    timerRef.current = window.setTimeout(() => setShown(null), closeDelayMilliseconds);
  }, [cancel]);

  const close = useCallback(() => {
    cancel();
    setShown(null);
  }, [cancel]);

  useEffect(() => cancel, [cancel]);

  return { shown, enter, keep: cancel, leave, close };
}
