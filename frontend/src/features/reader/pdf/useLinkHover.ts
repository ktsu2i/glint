import { useCallback, useState } from "react";
import { useTimeout } from "../../../shared/lib/useTimeout";

export const openDelayMilliseconds = 350;
export const closeDelayMilliseconds = 200;

/**
 * Opens a preview after the pointer rests on a link, and keeps it open while the pointer
 * moves from the link into the preview. Leaving both closes it.
 */
export function useLinkHover<T>() {
  const [shown, setShown] = useState<T | null>(null);
  const { start, clear } = useTimeout();

  const enter = useCallback(
    (target: T) => start(() => setShown(target), openDelayMilliseconds),
    [start],
  );

  const leave = useCallback(() => start(() => setShown(null), closeDelayMilliseconds), [start]);

  const close = useCallback(() => {
    clear();
    setShown(null);
  }, [clear]);

  return { shown, enter, keep: clear, leave, close };
}
