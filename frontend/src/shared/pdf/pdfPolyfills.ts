declare global {
  interface Map<K, V> {
    getOrInsertComputed(key: K, callbackfn: (key: K) => V): V;
    getOrInsert(key: K, value: V): V;
  }

  interface WeakMap<K extends WeakKey, V> {
    getOrInsertComputed(key: K, callbackfn: (key: K) => V): V;
    getOrInsert(key: K, value: V): V;
  }

  interface Uint8Array {
    toHex(): string;
  }

  interface Math {
    sumPrecise(items: Iterable<number>): number;
  }
}

// PDF.js uses Math.sumPrecise when it rebuilds TrueType fonts. Without it (Safari 18 /
// macOS 15 WKWebView), those fonts fail to load and text drawn as a clip path disappears.
if (typeof Math.sumPrecise !== "function") {
  Object.defineProperty(Math, "sumPrecise", {
    // Neumaier summation: compensated, which is precise enough for PDF.js's sums.
    value: function sumPrecise(items: Iterable<number>): number {
      let sum = -0;
      let compensation = 0;
      let naive = -0;
      for (const item of items) {
        if (typeof item !== "number") {
          throw new TypeError("Math.sumPrecise expects an iterable of numbers");
        }
        naive += item;
        const next = sum + item;
        compensation += Math.abs(sum) >= Math.abs(item) ? sum - next + item : item - next + sum;
        sum = next;
      }
      if (!Number.isFinite(naive)) {
        return naive;
      }
      return compensation === 0 ? sum : sum + compensation;
    },
    writable: true,
    configurable: true,
  });
}

if (typeof Uint8Array.prototype.toHex !== "function") {
  Object.defineProperty(Uint8Array.prototype, "toHex", {
    value: function toHex(this: Uint8Array): string {
      let result = "";
      for (const byte of this) {
        result += byte.toString(16).padStart(2, "0");
      }
      return result;
    },
    writable: true,
    configurable: true,
  });
}

type UpsertMap<K, V> = {
  has(key: K): boolean;
  get(key: K): V | undefined;
  set(key: K, value: V): unknown;
};

function installUpsertMethods(prototype: object): void {
  if (!("getOrInsertComputed" in prototype)) {
    Object.defineProperty(prototype, "getOrInsertComputed", {
      value: function getOrInsertComputed<K, V>(
        this: UpsertMap<K, V>,
        key: K,
        callbackfn: (key: K) => V,
      ): V {
        if (this.has(key)) {
          return this.get(key) as V;
        }
        const value = callbackfn(key);
        this.set(key, value);
        return value;
      },
      writable: true,
      configurable: true,
    });
  }

  if (!("getOrInsert" in prototype)) {
    Object.defineProperty(prototype, "getOrInsert", {
      value: function getOrInsert<K, V>(this: UpsertMap<K, V>, key: K, value: V): V {
        if (this.has(key)) {
          return this.get(key) as V;
        }
        this.set(key, value);
        return value;
      },
      writable: true,
      configurable: true,
    });
  }
}

installUpsertMethods(Map.prototype);
installUpsertMethods(WeakMap.prototype);

if (typeof ReadableStream !== "undefined" && !(Symbol.asyncIterator in ReadableStream.prototype)) {
  Object.defineProperty(ReadableStream.prototype, Symbol.asyncIterator, {
    value: function asyncIterator<R>(
      this: ReadableStream<R>,
      { preventCancel = false }: { preventCancel?: boolean } = {},
    ): AsyncIterableIterator<R> {
      const reader = this.getReader();
      return {
        async next() {
          try {
            const result = await reader.read();
            if (result.done) {
              reader.releaseLock();
            }
            return result as IteratorResult<R>;
          } catch (error) {
            reader.releaseLock();
            throw error;
          }
        },
        async return(value?: R) {
          if (preventCancel) {
            reader.releaseLock();
          } else {
            const cancelPromise = reader.cancel(value);
            reader.releaseLock();
            await cancelPromise;
          }
          return { value, done: true } as IteratorResult<R>;
        },
        [Symbol.asyncIterator]() {
          return this;
        },
      };
    },
    writable: true,
    configurable: true,
  });
}

export {};
