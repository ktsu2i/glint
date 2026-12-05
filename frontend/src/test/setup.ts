import { afterEach, vi } from "vite-plus/test";
import { cleanup } from "@testing-library/react";

// @wailsio/runtime starts an interval on import that throws after jsdom is torn down.
// Import it once here with setInterval stubbed; test files reuse this module.
const setInterval = window.setInterval;
window.setInterval = () => 0;
await import("@wailsio/runtime");
window.setInterval = setInterval;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
  configurable: true,
  value: vi.fn(),
});

Object.defineProperty(window, "matchMedia", {
  configurable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});
