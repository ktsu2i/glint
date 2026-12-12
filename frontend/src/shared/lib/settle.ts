/** The outcome of a load, so a component can show a failure without an error boundary. */
export type Settled<T> = { ok: true; value: T } | { ok: false; reason: unknown };

/** Turns a promise into one that always resolves, for components that read it with use(). */
export async function settle<T>(promise: Promise<T>): Promise<Settled<T>> {
  try {
    return { ok: true, value: await promise };
  } catch (reason) {
    return { ok: false, reason };
  }
}
