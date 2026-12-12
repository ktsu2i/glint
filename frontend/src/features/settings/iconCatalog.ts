import type { TFunction } from "i18next";
import type { TranslationKey } from "../../shared/i18n/locales/en";
import type { AccentPreference, IconPreference } from "../../shared/api/settings";

export type IconGroupId =
  | "basic"
  | "finishes"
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

/** The gallery in the order it shows: the basic tiles first, then the rest by kind. */
export const iconGroups: IconGroup[] = [
  { id: "basic", items: basicIcons },
  {
    id: "finishes",
    items: [
      "gradient-evergreen",
      "gradient-violet",
      "gradient-ember",
      "gradient-cobalt",
      "gradient-coral",
      "gradient-graphite",
      "neon-evergreen",
      "neon-violet",
      "neon-ember",
      "neon-cobalt",
      "neon-coral",
      "neon-graphite",
      "glass-evergreen",
      "glass-violet",
      "glass-ember",
      "glass-cobalt",
      "glass-coral",
      "glass-graphite",
      "clay-evergreen",
      "clay-violet",
      "clay-ember",
      "clay-cobalt",
      "clay-coral",
      "clay-graphite",
    ],
  },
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

export const accentOptions: AccentPreference[] = [
  "evergreen",
  "violet",
  "ember",
  "cobalt",
  "coral",
  "graphite",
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

/** The artwork of an icon; an unknown name has none. */
export function iconArt(icon: string): IconArt {
  const basic = basicImages[`./appicons/${icon}.png`];
  if (basic !== undefined) return { src: basic, padded: false };
  return { src: galleryImages[`./appicons/gallery/${icon}.svg`] ?? "", padded: true };
}

/** The group an icon belongs to; an unknown name counts as basic. */
export function iconGroupOf(icon: string): IconGroupId {
  return iconGroups.find((group) => group.items.some((item) => item === icon))?.id ?? "basic";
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
