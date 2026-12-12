import { useEffect, useEffectEvent } from "react";

type ListenerTarget = Window | Document | HTMLElement;

type EventMapOf<T extends ListenerTarget> = T extends Window
  ? WindowEventMap
  : T extends Document
    ? DocumentEventMap
    : HTMLElementEventMap;

/**
 * Listens for an event on a target while the component is mounted. The listener always sees the
 * latest props and state, so callers need not memoize it, and receives the target too. A null
 * target listens to nothing.
 */
export function useEventListener<T extends ListenerTarget, K extends keyof EventMapOf<T> & string>(
  target: T | null,
  type: K,
  listener: (event: EventMapOf<T>[K], target: T) => void,
  options?: { passive?: boolean },
): void {
  const onEvent = useEffectEvent(listener);
  const passive = options?.passive;

  useEffect(() => {
    if (!target) {
      return;
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- addEventListener types the listener by that same map.
    const handle = (event: Event) => onEvent(event as EventMapOf<T>[K], target);
    target.addEventListener(type, handle, passive === undefined ? undefined : { passive });
    return () => target.removeEventListener(type, handle);
  }, [target, type, passive]);
}
