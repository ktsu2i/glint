import type { TFunction } from "i18next";
import type { TranslationKey } from "../../shared/i18n/locales/en";
import type { AccentPreference, IconPreference } from "../../shared/api/settings";

export type IconGroupId =
  | "basic"
  | "gradient"
  | "neon"
  | "glass"
  | "clay"
  | "specials"
  | "year"
  | "nature"
  | "materials"
  | "graphic"
  | "atmosphere"
  | "craft"
  | "retro";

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

/** The gallery in the order it shows: the basic tiles first, then the rest by kind. */
export const iconGroups: IconGroup[] = [
  { id: "basic", items: basicIcons },
  { id: "gradient", items: finishInEveryColor("gradient") },
  { id: "neon", items: finishInEveryColor("neon") },
  { id: "glass", items: finishInEveryColor("glass") },
  { id: "clay", items: finishInEveryColor("clay") },
  {
    id: "specials",
    items: [
      "silver-foil",
      "gold-foil",
      "copper-foil",
      "diamond",
      "emerald",
      "ruby",
      "holo",
      "aurora",
      "riso",
      "obsidian",
      "pixel",
      "marble",
      "letterpress",
      "walnut",
      "sunset",
      "jelly",
      "stitched",
    ],
  },
  {
    id: "year",
    items: [
      "new-year",
      "chocolate",
      "ume",
      "new-leaves",
      "koinobori",
      "ajisai",
      "watermelon",
      "hanabi",
      "tsukimi",
      "halloween",
      "ginkgo",
      "gift",
    ],
  },
  { id: "nature", items: ["sakura", "autumn", "snow", "matcha", "honey", "sea-glass"] },
  { id: "materials", items: ["concrete", "terrazzo", "porcelain", "frost", "cork", "velvet"] },
  { id: "graphic", items: ["outline", "halftone", "origami", "isometric", "glitch", "pop"] },
  { id: "atmosphere", items: ["candlelight", "ocean", "forest", "sumi", "stained-glass", "lava"] },
  { id: "craft", items: ["knit", "papercut", "mosaic", "cross-stitch", "linocut", "leather"] },
  { id: "retro", items: ["terminal", "vaporwave", "lcd", "wireframe", "e-ink", "liquid-chrome"] },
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
  "silver-foil": "icons.name.silverFoil",
  "gold-foil": "icons.name.goldFoil",
  "copper-foil": "icons.name.copperFoil",
  diamond: "icons.name.diamond",
  emerald: "icons.name.emerald",
  ruby: "icons.name.ruby",
  holo: "icons.name.holo",
  aurora: "icons.name.aurora",
  riso: "icons.name.riso",
  obsidian: "icons.name.obsidian",
  pixel: "icons.name.pixel",
  marble: "icons.name.marble",
  letterpress: "icons.name.letterpress",
  walnut: "icons.name.walnut",
  sunset: "icons.name.sunset",
  jelly: "icons.name.jelly",
  stitched: "icons.name.stitched",
  "new-year": "icons.name.newYear",
  chocolate: "icons.name.chocolate",
  ume: "icons.name.ume",
  "new-leaves": "icons.name.newLeaves",
  koinobori: "icons.name.koinobori",
  ajisai: "icons.name.ajisai",
  watermelon: "icons.name.watermelon",
  hanabi: "icons.name.hanabi",
  tsukimi: "icons.name.tsukimi",
  halloween: "icons.name.halloween",
  ginkgo: "icons.name.ginkgo",
  gift: "icons.name.gift",
  sakura: "icons.name.sakura",
  autumn: "icons.name.autumn",
  snow: "icons.name.snow",
  matcha: "icons.name.matcha",
  honey: "icons.name.honey",
  "sea-glass": "icons.name.seaGlass",
  concrete: "icons.name.concrete",
  terrazzo: "icons.name.terrazzo",
  porcelain: "icons.name.porcelain",
  frost: "icons.name.frost",
  cork: "icons.name.cork",
  velvet: "icons.name.velvet",
  outline: "icons.name.outline",
  halftone: "icons.name.halftone",
  origami: "icons.name.origami",
  isometric: "icons.name.isometric",
  glitch: "icons.name.glitch",
  pop: "icons.name.pop",
  candlelight: "icons.name.candlelight",
  ocean: "icons.name.ocean",
  forest: "icons.name.forest",
  sumi: "icons.name.sumi",
  "stained-glass": "icons.name.stainedGlass",
  lava: "icons.name.lava",
  knit: "icons.name.knit",
  papercut: "icons.name.papercut",
  mosaic: "icons.name.mosaic",
  "cross-stitch": "icons.name.crossStitch",
  linocut: "icons.name.linocut",
  leather: "icons.name.leather",
  terminal: "icons.name.terminal",
  vaporwave: "icons.name.vaporwave",
  lcd: "icons.name.lcd",
  wireframe: "icons.name.wireframe",
  "e-ink": "icons.name.eInk",
  "liquid-chrome": "icons.name.liquidChrome",
};

const aboutKeys: Partial<Record<string, TranslationKey>> = {
  "silver-foil": "icons.about.silverFoil",
  "gold-foil": "icons.about.goldFoil",
  "copper-foil": "icons.about.copperFoil",
  diamond: "icons.about.diamond",
  emerald: "icons.about.emerald",
  ruby: "icons.about.ruby",
  holo: "icons.about.holo",
  aurora: "icons.about.aurora",
  riso: "icons.about.riso",
  obsidian: "icons.about.obsidian",
  pixel: "icons.about.pixel",
  marble: "icons.about.marble",
  letterpress: "icons.about.letterpress",
  walnut: "icons.about.walnut",
  sunset: "icons.about.sunset",
  jelly: "icons.about.jelly",
  stitched: "icons.about.stitched",
  concrete: "icons.about.concrete",
  terrazzo: "icons.about.terrazzo",
  porcelain: "icons.about.porcelain",
  frost: "icons.about.frost",
  cork: "icons.about.cork",
  velvet: "icons.about.velvet",
  outline: "icons.about.outline",
  halftone: "icons.about.halftone",
  origami: "icons.about.origami",
  isometric: "icons.about.isometric",
  glitch: "icons.about.glitch",
  pop: "icons.about.pop",
  candlelight: "icons.about.candlelight",
  ocean: "icons.about.ocean",
  forest: "icons.about.forest",
  sumi: "icons.about.sumi",
  "stained-glass": "icons.about.stainedGlass",
  lava: "icons.about.lava",
  knit: "icons.about.knit",
  papercut: "icons.about.papercut",
  mosaic: "icons.about.mosaic",
  "cross-stitch": "icons.about.crossStitch",
  linocut: "icons.about.linocut",
  leather: "icons.about.leather",
  terminal: "icons.about.terminal",
  vaporwave: "icons.about.vaporwave",
  lcd: "icons.about.lcd",
  wireframe: "icons.about.wireframe",
  "e-ink": "icons.about.eInk",
  "liquid-chrome": "icons.about.liquidChrome",
  sakura: "icons.about.sakura",
  autumn: "icons.about.autumn",
  snow: "icons.about.snow",
  matcha: "icons.about.matcha",
  honey: "icons.about.honey",
  "sea-glass": "icons.about.seaGlass",
  "new-year": "icons.about.newYear",
  chocolate: "icons.about.chocolate",
  ume: "icons.about.ume",
  "new-leaves": "icons.about.newLeaves",
  koinobori: "icons.about.koinobori",
  ajisai: "icons.about.ajisai",
  watermelon: "icons.about.watermelon",
  hanabi: "icons.about.hanabi",
  tsukimi: "icons.about.tsukimi",
  halloween: "icons.about.halloween",
  ginkgo: "icons.about.ginkgo",
  gift: "icons.about.gift",
};

// The basic tiles are PNGs drawn on the macOS icon grid; the gallery icons are their SVG
// source, which fills the whole image.
const basicImages = import.meta.glob<string>("./appicons/*.png", {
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
  const basic = basicImages[`./appicons/${icon}.png`];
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
 * The heading of an icon shown under its group: a finish in six colors goes by its color
 * alone, since the group names the finish.
 */
export function iconTitle(icon: string, t: TFunction): string {
  const kind = kindOf(icon);
  if (kind === null || kind === "white") return iconName(icon, t);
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
