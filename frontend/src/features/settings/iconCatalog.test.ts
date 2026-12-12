import { createInstance } from "i18next";
import { describe, expect, it } from "vite-plus/test";
import { resources } from "../../shared/i18n/i18n";
import {
  iconAbout,
  iconArt,
  iconColors,
  iconGroupOf,
  iconGroups,
  iconName,
  iconTitle,
} from "./iconCatalog";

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
    expect(icons).toHaveLength(54);
    expect(new Set(icons).size).toBe(icons.length);
    expect(iconGroups[0]?.items.slice(0, 2)).toEqual(["evergreen", "violet"]);
    expect(iconGroups.map((group) => group.id)).toEqual([
      "basic",
      "neon",
      "glass",
      "clay",
      "metal",
      "gems",
      "materials",
      "light",
      "specials",
    ]);
  });

  it("has artwork and a name for every icon", () => {
    expect(icons.filter((icon) => iconArt(icon).src === "")).toEqual([]);
    expect(icons.filter((icon) => iconName(icon, t) === "")).toEqual([]);
    expect(icons.filter((icon) => iconAbout(icon, t) === "")).toEqual([]);
    expect(icons.filter((icon) => iconAbout(icon, translator("ja")).startsWith("icons."))).toEqual(
      [],
    );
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
    expect(iconName("walnut", translator("ja"))).toBe("ウォルナット");
  });

  it("falls back for a name it does not know", () => {
    expect(iconArt("teal")).toEqual({ src: "", padded: true });
    expect(iconName("teal", t)).toBe("Evergreen");
    expect(iconAbout("teal", t)).toBe("");
    expect(iconTitle("teal", t)).toBe("Evergreen");
    expect(iconColors("teal")).toEqual([]);
    expect(iconGroupOf("teal")).toBe("basic");
  });

  it("heads a finish in six colors with its color alone", () => {
    expect(iconTitle("neon-coral", t)).toBe("Coral");
    expect(iconTitle("gradient-coral", t)).toBe("Gradient · Coral");
    expect(iconGroupOf("gradient-coral")).toBe("basic");
    expect(iconTitle("ember", t)).toBe("Ember");
    expect(iconTitle("ember-light", t)).toBe("Ember on white");
    expect(iconTitle("gold-foil", t)).toBe("Gold foil");
  });

  it("tells about an icon and offers its other colors", () => {
    expect(iconAbout("gold-foil", t)).toBe("Gilt stamped into oxblood leather, like an old spine.");
    expect(iconAbout("neon-coral", t)).toBe("Two glowing tubes; the band of light is the gap.");
    expect(iconAbout("violet-light", translator("ja"))).toBe("白いタイルに、色付きのリボン。");
    expect(iconColors("glass-ember").map((color) => color.icon)).toEqual([
      "glass-evergreen",
      "glass-violet",
      "glass-ember",
      "glass-cobalt",
      "glass-coral",
      "glass-graphite",
    ]);
    expect(iconColors("ember")[1]).toEqual({ accent: "violet", icon: "violet" });
    expect(iconColors("ember-light")[1]).toEqual({ accent: "violet", icon: "violet-light" });
    expect(iconColors("gold-foil")).toEqual([]);
    expect(iconGroupOf("walnut")).toBe("materials");
    expect(iconGroupOf("jelly")).toBe("specials");
  });
});
