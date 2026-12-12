import type { TFunction } from "i18next";
import type { TranslationKey } from "../../shared/i18n/locales/en";
import type { AccentPreference, IconPreference } from "../../shared/api/settings";

export type IconGroupId =
  | "basic"
  | "neon"
  | "glass"
  | "clay"
  | "metal"
  | "gems"
  | "materials"
  | "light"
  | "specials";

type IconGroup = { id: IconGroupId; items: IconPreference[] };

/** The basic icons: the dark tiles, then the white ones. */
export const basicIcons: IconPreference[] = [
  "evergreen",
  "violet",
  "ember",
  "cobalt",
  "coral",
  "graphite",
  "evergreen-light",
  "violet-light",
  "ember-light",
  "cobalt-light",
  "coral-light",
  "graphite-light",
];

export const accentOptions: AccentPreference[] = [
  "evergreen",
  "violet",
  "ember",
  "cobalt",
  "coral",
  "graphite",
];

/** One finish in every color, in the order of the themes. */
function finishInEveryColor(name: "gradient" | "neon" | "glass" | "clay"): IconPreference[] {
  return accentOptions.map((accent) => `${name}-${accent}` as const);
}

/**
 * The gallery in the order it shows: the basic tiles and the gradients first, then the rest
 * by kind.
 */
export const iconGroups: IconGroup[] = [
  { id: "basic", items: [...basicIcons, ...finishInEveryColor("gradient")] },
  { id: "neon", items: finishInEveryColor("neon") },
  { id: "glass", items: finishInEveryColor("glass") },
  { id: "clay", items: finishInEveryColor("clay") },
  {
    id: "metal",
    items: ["gold-foil", "silver-foil", "copper-foil", "rose-gold-foil", "chrome", "titanium"],
  },
  { id: "gems", items: ["diamond", "emerald", "ruby"] },
  { id: "materials", items: ["marble", "walnut", "obsidian"] },
  { id: "light", items: ["holo", "aurora", "sunset"] },
  { id: "specials", items: ["riso", "pixel", "jelly"] },
];

export const accentNameKeys: Record<AccentPreference, TranslationKey> = {
  evergreen: "settings.accentEvergreen",
  violet: "settings.accentViolet",
  ember: "settings.accentEmber",
  cobalt: "settings.accentCobalt",
  coral: "settings.accentCoral",
  graphite: "settings.accentGraphite",
};

const finishKeys: Record<string, TranslationKey> = {
  gradient: "icons.finish.gradient",
  neon: "icons.finish.neon",
  glass: "icons.finish.glass",
  clay: "icons.finish.clay",
};

const nameKeys: Partial<Record<string, TranslationKey>> = {
  "gold-foil": "icons.name.goldFoil",
  "silver-foil": "icons.name.silverFoil",
  "copper-foil": "icons.name.copperFoil",
  "rose-gold-foil": "icons.name.roseGoldFoil",
  chrome: "icons.name.chrome",
  titanium: "icons.name.titanium",
  diamond: "icons.name.diamond",
  emerald: "icons.name.emerald",
  ruby: "icons.name.ruby",
  holo: "icons.name.holo",
  aurora: "icons.name.aurora",
  riso: "icons.name.riso",
  obsidian: "icons.name.obsidian",
  pixel: "icons.name.pixel",
  marble: "icons.name.marble",
  walnut: "icons.name.walnut",
  sunset: "icons.name.sunset",
  jelly: "icons.name.jelly",
};

const aboutKeys: Partial<Record<string, TranslationKey>> = {
  "gold-foil": "icons.about.goldFoil",
  "silver-foil": "icons.about.silverFoil",
  "copper-foil": "icons.about.copperFoil",
  "rose-gold-foil": "icons.about.roseGoldFoil",
  chrome: "icons.about.chrome",
  titanium: "icons.about.titanium",
  diamond: "icons.about.diamond",
  emerald: "icons.about.emerald",
  ruby: "icons.about.ruby",
  holo: "icons.about.holo",
  aurora: "icons.about.aurora",
  riso: "icons.about.riso",
  obsidian: "icons.about.obsidian",
  pixel: "icons.about.pixel",
  marble: "icons.about.marble",
  walnut: "icons.about.walnut",
  sunset: "icons.about.sunset",
  jelly: "icons.about.jelly",
};

// The basic tiles are drawn on the macOS icon grid (an 824 px tile on a 1024 px canvas, with
// room for the white tiles' shadow); the gallery icons fill the whole image.
const basicImages = import.meta.glob<string>("./appicons/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
});
const galleryImages = import.meta.glob<string>("./appicons/gallery/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
});

type IconArt = { src: string; padded: boolean };

/** The group an icon belongs to; an unknown name counts as basic. */
export function iconGroupOf(icon: string): IconGroupId {
  return iconGroups.find((group) => group.items.some((item) => item === icon))?.id ?? "basic";
}

/** The artwork of an icon; an unknown name has none. */
export function iconArt(icon: string): IconArt {
  const basic = basicImages[`./appicons/${icon}.svg`];
  if (basic !== undefined) return { src: basic, padded: false };
  return { src: galleryImages[`./appicons/gallery/${icon}.svg`] ?? "", padded: true };
}

function accentOf(value: string): AccentPreference {
  return accentOptions.find((accent) => accent === value) ?? "evergreen";
}

/** The name of an icon in the current language. */
export function iconName(icon: string, t: TFunction): string {
  const named = nameKeys[icon];
  if (named !== undefined) return t(named);
  const dash = icon.indexOf("-");
  const first = dash < 0 ? icon : icon.slice(0, dash);
  const second = dash < 0 ? "" : icon.slice(dash + 1);
  const finish = finishKeys[first];
  if (finish !== undefined) {
    return t(finish, { color: t(accentNameKeys[accentOf(second)]) });
  }
  const color = t(accentNameKeys[accentOf(first)]);
  return second === "light" ? t("settings.appIconLight", { color }) : color;
}

const finishes = ["gradient", "neon", "glass", "clay"] as const;
type Kind = (typeof finishes)[number] | "dark" | "white";

const kindAboutKeys: Record<Kind, TranslationKey> = {
  dark: "icons.about.dark",
  white: "icons.about.white",
  gradient: "icons.about.gradient",
  neon: "icons.about.neon",
  glass: "icons.about.glass",
  clay: "icons.about.clay",
};

/** The family an icon belongs to: one finish or tile in six colors, or none. */
function kindOf(icon: string): Kind | null {
  const dash = icon.indexOf("-");
  const first = dash < 0 ? icon : icon.slice(0, dash);
  const finish = finishes.find((name) => name === first);
  if (finish !== undefined) return finish;
  if (!accentOptions.some((accent) => accent === first)) return null;
  return icon.endsWith("-light") ? "white" : "dark";
}

/**
 * The heading of an icon shown under its group: a dark tile or a finish with its own group
 * goes by its color alone, since the group names it. The gradients share the basic group,
 * so they keep their full name.
 */
export function iconTitle(icon: string, t: TFunction): string {
  const kind = kindOf(icon);
  if (kind === null || kind === "white" || kind === "gradient") return iconName(icon, t);
  const dash = icon.indexOf("-");
  return t(accentNameKeys[accentOf(dash < 0 ? icon : icon.slice(dash + 1))]);
}

/** A sentence about an icon in the current language. */
export function iconAbout(icon: string, t: TFunction): string {
  const own = aboutKeys[icon];
  if (own !== undefined) return t(own);
  const kind = kindOf(icon);
  return kind === null ? "" : t(kindAboutKeys[kind]);
}

function colored(kind: Kind, accent: AccentPreference): IconPreference {
  if (kind === "dark") return accent;
  if (kind === "white") return `${accent}-light`;
  return `${kind}-${accent}`;
}

/** The same icon in each of the six colors, for the icons that come in all of them. */
export function iconColors(
  icon: string,
): Array<{ accent: AccentPreference; icon: IconPreference }> {
  const kind = kindOf(icon);
  if (kind === null) return [];
  return accentOptions.map((accent) => ({ accent, icon: colored(kind, accent) }));
}
