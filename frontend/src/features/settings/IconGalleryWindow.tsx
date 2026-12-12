import { useTranslation } from "react-i18next";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { IconPreference } from "../../shared/api/settings";
import type { TranslationKey } from "../../shared/i18n/locales/en";
import { I18nProvider } from "../../shared/i18n/i18n";
import { Segmented, SettingsError } from "./controls";
import {
  accentNameKeys,
  iconAbout,
  iconArt,
  iconColors,
  iconGroupOf,
  iconGroups,
  iconName,
  type IconGroupId,
} from "./iconCatalog";
import { useIconGallery, type IconFilter } from "./useIconGallery";
import "./settings.css";

const groupNameKeys: Record<IconGroupId, TranslationKey> = {
  basic: "icons.group.basic",
  gradient: "icons.group.gradient",
  neon: "icons.group.neon",
  glass: "icons.group.glass",
  clay: "icons.group.clay",
  specials: "icons.group.specials",
  year: "icons.group.year",
  nature: "icons.group.nature",
  materials: "icons.group.materials",
  graphic: "icons.group.graphic",
  atmosphere: "icons.group.atmosphere",
  craft: "icons.group.craft",
  retro: "icons.group.retro",
};

function IconArt({ icon, size }: { icon: IconPreference; size: number }) {
  const art = iconArt(icon);
  return (
    <img
      src={art.src}
      alt=""
      width={size}
      height={size}
      className={art.padded ? "icon-art is-padded" : "icon-art"}
    />
  );
}

export function IconGalleryWindow() {
  const { t } = useTranslation();
  const gallery = useIconGallery();
  const filters: Array<{ id: IconFilter; label: string; count: number }> = [
    { id: "all", label: t("icons.all"), count: gallery.total },
    ...iconGroups.map((group) => ({
      id: group.id,
      label: t(groupNameKeys[group.id]),
      count: group.items.length,
    })),
  ];

  const inUse = gallery.selected === gallery.inUse;
  const colors = iconColors(gallery.selected);

  return (
    <main className="settings-window icon-gallery">
      <header className="icon-gallery-header">
        <h1>{t("icons.title")}</h1>
        <span className="icon-gallery-count">{t("icons.count", { count: gallery.total })}</span>
        <label className="icon-gallery-search">
          <MagnifyingGlassIcon size={13} aria-hidden="true" />
          <input
            type="search"
            aria-label={t("icons.search")}
            placeholder={t("icons.search")}
            value={gallery.query}
            onChange={(event) => gallery.setQuery(event.target.value)}
          />
        </label>
      </header>
      <div className="icon-gallery-body">
        <nav className="icon-gallery-groups" aria-label={t("icons.groups")}>
          {filters.map((filter) => (
            <button
              key={filter.id}
              type="button"
              aria-pressed={gallery.filter === filter.id}
              onClick={() => gallery.setFilter(filter.id)}
            >
              <span>{filter.label}</span>
              <small>{filter.count}</small>
            </button>
          ))}
        </nav>
        <div className="icon-gallery-grid">
          {gallery.groups.length === 0 ? (
            <p className="icon-gallery-empty">{t("icons.empty")}</p>
          ) : (
            gallery.groups.map((group) => (
              <section key={group.id} aria-label={t(groupNameKeys[group.id])}>
                <h2>{t(groupNameKeys[group.id])}</h2>
                <div className="icon-gallery-items">
                  {group.items.map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-label={iconName(item, t)}
                      title={iconName(item, t)}
                      aria-pressed={gallery.selected === item}
                      aria-current={gallery.inUse === item ? "true" : undefined}
                      onClick={() => gallery.select(item)}
                    >
                      <IconArt icon={item} size={60} />
                    </button>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
        <aside className="icon-gallery-detail" aria-label={t("icons.selected")}>
          <div className={`icon-gallery-preview is-${gallery.backdrop}`}>
            <IconArt icon={gallery.selected} size={150} />
          </div>
          <Segmented
            label={t("icons.backdrop")}
            options={[
              { value: "light", label: t("icons.backdropLight") },
              { value: "dark", label: t("icons.backdropDark") },
            ]}
            value={gallery.backdrop}
            onChange={gallery.setBackdrop}
          />
          <div className="icon-gallery-title">
            <h2>{iconName(gallery.selected, t)}</h2>
            <span>{t(groupNameKeys[iconGroupOf(gallery.selected)])}</span>
            <p>{iconAbout(gallery.selected, t)}</p>
          </div>
          {colors.length > 0 ? (
            <div className="icon-gallery-colors" role="group" aria-label={t("icons.colors")}>
              {colors.map((color) => (
                <button
                  key={color.accent}
                  type="button"
                  className={`settings-accent is-${color.accent}`}
                  aria-label={t(accentNameKeys[color.accent])}
                  aria-pressed={gallery.selected === color.icon}
                  onClick={() => gallery.select(color.icon)}
                >
                  <span className="settings-accent-swatch" aria-hidden="true" />
                </button>
              ))}
            </div>
          ) : null}
          <SettingsError message={gallery.error} />
          <button
            type="button"
            className="icon-gallery-use"
            disabled={inUse || gallery.busy}
            onClick={() => void gallery.use()}
          >
            {inUse ? t("icons.inUse") : t("icons.use")}
          </button>
        </aside>
      </div>
    </main>
  );
}

export function IconGalleryWindowApp() {
  return (
    <I18nProvider>
      <IconGalleryWindow />
    </I18nProvider>
  );
}
