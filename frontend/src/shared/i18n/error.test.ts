import { describe, expect, it } from "vite-plus/test";

import { LocalizedError, errorMessage, translateLocalizedError } from "./error";
import { resources } from "./i18n";
import type { TranslationKey } from "./locales/en";

function translate(language: "en" | "ja") {
  return (key: TranslationKey, values: Record<string, string | number> = {}) => {
    let message = resources[language].translation[key];
    for (const [name, value] of Object.entries(values)) {
      message = message.replaceAll(`{${name}}`, String(value));
    }
    return message;
  };
}

describe("translateLocalizedError", () => {
  it("translates the key with its values", () => {
    const error = new LocalizedError("error.fetchPdf", { status: 404 });

    expect(translateLocalizedError(error, translate("en"))).toBe(
      resources.en.translation["error.fetchPdf"].replaceAll("{status}", "404"),
    );
  });

  it("keeps the translation key as the error message", () => {
    const error = new LocalizedError("error.invalidPdf");

    expect(error.message).toBe("error.invalidPdf");
    expect(error.name).toBe("LocalizedError");
  });
});

describe("errorMessage", () => {
  it("uses the message of an error", () => {
    expect(errorMessage(new Error("failed"), "fallback")).toBe("failed");
  });

  it("falls back for anything that is not an error", () => {
    expect(errorMessage("failed", "fallback")).toBe("fallback");
  });
});
