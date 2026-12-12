import { createInstance } from "i18next";
import { describe, expect, it } from "vite-plus/test";
import { resources } from "../../shared/i18n/i18n";
import { iconArt, iconGroupOf, iconGroups, iconName } from "./iconCatalog";

function translator(language: "en" | "ja") {
  const instance = createInstance();
  void instance.init({
    resources,
    lng: language,
    keySeparator: false,
    initAsync: false,
    interpolation: { escapeValue: false, prefix: "{", suffix: "}" },
  });
  return instance.t;
}

const t = translator("en");

describe("icon catalog", () => {
  const icons = iconGroups.flatMap((group) => group.items);

  it("lists every icon once, the basic tiles first", () => {
    expect(icons).toHaveLength(101);
    expect(new Set(icons).size).toBe(icons.length);
    expect(iconGroups[0]?.items.slice(0, 2)).toEqual(["evergreen", "violet"]);
  });

  it("has artwork and a name for every icon", () => {
    expect(icons.filter((icon) => iconArt(icon).src === "")).toEqual([]);
    expect(icons.filter((icon) => iconName(icon, t) === "")).toEqual([]);
  });

  it("insets only the gallery artwork", () => {
    expect(iconArt("violet").padded).toBe(false);
    expect(iconArt("violet-light").padded).toBe(false);
    expect(iconArt("gold-foil").padded).toBe(true);
  });

  it("names the basic tiles and the finishes after their color", () => {
    expect(iconName("ember", t)).toBe("Ember");
    expect(iconName("ember-light", t)).toBe("Ember on white");
    expect(iconName("neon-cobalt", t)).toBe("Neon · Cobalt");
    expect(iconName("gold-foil", t)).toBe("Gold foil");
    expect(iconName("cross-stitch", translator("ja"))).toBe("クロスステッチ");
  });

  it("falls back for a name it does not know", () => {
    expect(iconArt("teal")).toEqual({ src: "", padded: true });
    expect(iconName("teal", t)).toBe("Evergreen");
    expect(iconGroupOf("teal")).toBe("basic");
    expect(iconGroupOf("sumi")).toBe("atmosphere");
  });
});
