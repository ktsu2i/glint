import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { View } from "foliate-js/view.js";
import type { ReaderPanel } from "../common/ReaderTopBar";

type Place = { location: { cfi: string; section: number } };

export function usePlaceLabels(
  view: View | null,
  openPanel: ReaderPanel | null,
  highlights: Place[],
  bookmarks: Place[],
) {
  const { t } = useTranslation();
  const [labels, setLabels] = useState<Record<string, string>>({});

  useEffect(() => {
    if ((openPanel !== "highlights" && openPanel !== "bookmarks") || !view) {
      return;
    }
    let active = true;
    const places = openPanel === "highlights" ? highlights : bookmarks;
    const missing = [...new Set(places.map((place) => place.location.cfi))].filter(
      (cfi) => !(cfi in labels),
    );
    const label = async () => {
      const found: Record<string, string> = {};
      for (const cfi of missing) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- sections are loaded one at a time, so this runs in order.
        const item = await view.getTOCItemOf(cfi).catch(() => null);
        found[cfi] = (item?.label ?? "").trim();
      }
      if (active && missing.length > 0) {
        setLabels((current) => ({ ...current, ...found }));
      }
    };
    void label();
    return () => {
      active = false;
    };
  }, [openPanel, view, highlights, bookmarks, labels]);

  return (place: Place) =>
    labels[place.location.cfi] || t("reader.sectionNumber", { number: place.location.section });
}
