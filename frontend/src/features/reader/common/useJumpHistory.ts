import { useState } from "react";

type HistoryState<T> = {
  back: T[];
  forward: T[];
  /** The group of the last recorded jump, so consecutive jumps of one group share an entry. */
  group: string | null;
  /** A jump was recorded and its landing has not been seen yet. */
  pending: boolean;
  /** Where the last recorded jump landed. */
  landing: T | null;
  /** The location last seen, to notice when the reader moves. */
  seen: T | null;
};

type JumpHistoryOptions<T> = {
  /** Where the reader is now, or null before the book is ready. */
  current: T | null;
  same: (a: T, b: T) => boolean;
  go: (location: T) => void;
};

/**
 * Remembers where the reader was before each jump (table of contents, search, lists,
 * links, page input, slider), so it can go back and forward again. Page turns are not
 * jumps. Call record just before a jump; jumps with the same group that follow each
 * other without the reader moving in between share one entry.
 */
export function useJumpHistory<T>({ current, same, go }: JumpHistoryOptions<T>) {
  const [state, setState] = useState<HistoryState<T>>({
    back: [],
    forward: [],
    group: null,
    pending: false,
    landing: null,
    seen: current,
  });

  if (!Object.is(state.seen, current)) {
    let next: HistoryState<T> = { ...state, seen: current };
    if (state.pending && current !== null) {
      next = { ...next, pending: false, landing: current };
      // A jump that ends where it started is no jump.
      const origin = state.back.at(-1);
      if (origin !== undefined && same(origin, current)) {
        next = { ...next, back: state.back.slice(0, -1), group: null };
      }
    }
    setState(next);
  }

  function record(group?: string) {
    if (current === null) {
      return;
    }
    setState((previous) => {
      const grouped =
        group !== undefined &&
        group === previous.group &&
        (previous.pending || (previous.landing !== null && same(current, previous.landing)));
      if (grouped) {
        return { ...previous, pending: true };
      }
      return {
        ...previous,
        back: [...previous.back, current],
        forward: [],
        group: group ?? null,
        pending: true,
      };
    });
  }

  function travel(from: "back" | "forward") {
    const target = state[from].at(-1);
    if (target === undefined || current === null) {
      return;
    }
    const to = from === "back" ? "forward" : "back";
    setState({
      ...state,
      [from]: state[from].slice(0, -1),
      [to]: [...state[to], current],
      group: null,
      pending: false,
      landing: null,
    });
    go(target);
  }

  return {
    back: state.back.at(-1) ?? null,
    forward: state.forward.at(-1) ?? null,
    record,
    goBack: () => travel("back"),
    goForward: () => travel("forward"),
  };
}

/** Whether a key press asks to go back (⌘[) or forward (⌘]) in the jump history. */
export function historyKey(event: KeyboardEvent): "back" | "forward" | null {
  if (!event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
    return null;
  }
  return event.key === "[" ? "back" : event.key === "]" ? "forward" : null;
}
