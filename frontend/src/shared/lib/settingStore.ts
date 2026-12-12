import { useSyncExternalStore } from "react";

export type SettingSnapshot<T> = {
  value: T;
  loading: boolean;
  /** Why the last load failed; undefined once a load or a new value succeeds. */
  loadFailure: unknown;
};

export type SettingStore<T> = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => SettingSnapshot<T>;
  /** Shows a new value at once, and drops any load still on its way. */
  set: (value: T) => void;
};

type SettingStoreOptions<T> = {
  initial: T;
  load: () => Promise<T>;
  /** Follows changes saved in other windows: `set` takes a new value, `reload` loads again. */
  follow?: (changes: { set: (value: T) => void; reload: () => void }) => () => void;
  onLoadError?: (reason: unknown) => void;
};

/**
 * One saved setting shared by everything on screen that reads it. The first reader loads it
 * and starts following changes; when the last one goes, the store forgets the value, so the
 * next reader loads it again.
 */
export function createSettingStore<T>({
  initial,
  load,
  follow,
  onLoadError,
}: SettingStoreOptions<T>): SettingStore<T> {
  const unloaded: SettingSnapshot<T> = { value: initial, loading: true, loadFailure: undefined };
  const listeners = new Set<() => void>();
  let snapshot = unloaded;
  // Bumped by every new value, so a load that started before it does not overwrite it.
  let generation = 0;
  let stopFollowing: (() => void) | undefined;

  function publish(next: SettingSnapshot<T>) {
    snapshot = next;
    listeners.forEach((listener) => listener());
  }

  function set(value: T) {
    generation += 1;
    publish({ value, loading: false, loadFailure: undefined });
  }

  async function reload() {
    generation += 1;
    const started = generation;
    try {
      const value = await load();
      if (generation === started) {
        publish({ value, loading: false, loadFailure: undefined });
      }
    } catch (reason) {
      if (generation === started) {
        onLoadError?.(reason);
        publish({ ...snapshot, loading: false, loadFailure: reason });
      }
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        stopFollowing = follow?.({ set, reload: () => void reload() });
        void reload();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) {
          return;
        }
        stopFollowing?.();
        stopFollowing = undefined;
        generation += 1;
        snapshot = unloaded;
      };
    },
    getSnapshot: () => snapshot,
    set,
  };
}

export function useSettingStore<T>(store: SettingStore<T>): SettingSnapshot<T> {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
