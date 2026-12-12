import { useLayoutEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AccentPreference, IconPreference, ThemePreference } from "../../shared/api/settings";
import { accentStore, iconStore, themeStore } from "../../shared/api/settingStores";
import { iconGroups, iconName, type IconGroupId } from "./iconCatalog";
import { saveAccent, saveIcon, saveTheme } from "./settingsValues";
import { syncDocumentAccent, syncDocumentTheme } from "./theme";
import { useSavedSetting } from "./useSavedSetting";

export type IconFilter = IconGroupId | "all";

/**
 * The state of the icon gallery: the icon in use, the one on show in the panel, and
 * which icons show. The window follows the mode and color theme saved in other windows.
 */
export function useIconGallery() {
  const { t } = useTranslation();
  const theme = useSavedSetting<ThemePreference>({
    store: themeStore,
    save: saveTheme,
    loadError: "error.loadAppearance",
    saveError: "error.saveAppearance",
  });
  const accent = useSavedSetting<AccentPreference>({
    store: accentStore,
    save: saveAccent,
    loadError: "error.loadAppearance",
    saveError: "error.saveAppearance",
  });
  const icon = useSavedSetting<IconPreference>({
    store: iconStore,
    save: saveIcon,
    loadError: "error.loadAppearance",
    saveError: "error.saveAppearance",
  });
  useLayoutEffect(() => syncDocumentTheme(theme.value), [theme.value]);
  useLayoutEffect(() => syncDocumentAccent(accent.value), [accent.value]);

  const [filter, setFilter] = useState<IconFilter>("all");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<IconPreference | null>(null);
  const selected = picked ?? icon.value;

  const groups = useMemo(() => {
    const words = query.trim().toLocaleLowerCase();
    return iconGroups
      .filter((group) => filter === "all" || group.id === filter)
      .map((group) => ({
        id: group.id,
        items: group.items.filter(
          (item) => words === "" || iconName(item, t).toLocaleLowerCase().includes(words),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [filter, query, t]);

  return {
    groups,
    total: iconGroups.reduce((count, group) => count + group.items.length, 0),
    filter,
    setFilter,
    query,
    setQuery,
    /** The icon on show in the panel: the one picked in the grid, or the one in use. */
    selected,
    select: setPicked,
    inUse: icon.value,
    busy: icon.busy,
    error: icon.error,
    use: () => icon.change(selected),
  };
}
