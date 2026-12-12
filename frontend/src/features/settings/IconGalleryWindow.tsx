import { useTranslation } from "react-i18next";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { IconPreference } from "../../shared/api/settings";
import type { TranslationKey } from "../../shared/i18n/locales/en";
import { I18nProvider } from "../../shared/i18n/i18n";
import { SettingsError } from "./controls";
import { iconArt, iconGroupOf, iconGroups, iconName, type IconGroupId } from "./iconCatalog";
import { useIconGallery, type IconFilter } from "./useIconGallery";
import "./settings.css";

const groupNameKeys: Record<IconGroupId, TranslationKey> = {
  basic: "icons.group.basic",
  finishes: "icons.group.finishes",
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
                      aria-pressed={gallery.selected === item}
                      onClick={() => gallery.select(item)}
                    >
                      <IconArt icon={item} size={64} />
                      <span>{iconName(item, t)}</span>
                    </button>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
        <aside className="icon-gallery-detail" aria-label={t("icons.selected")}>
          <IconArt icon={gallery.selected} size={128} />
          <div className="icon-gallery-title">
            <h2>{iconName(gallery.selected, t)}</h2>
            <span>{t(groupNameKeys[iconGroupOf(gallery.selected)])}</span>
          </div>
          <figure className="icon-gallery-dock">
            <div aria-hidden="true">
              <span />
              <span />
              <IconArt icon={gallery.selected} size={40} />
              <span />
              <span />
            </div>
            <figcaption>{t("icons.dock")}</figcaption>
          </figure>
          <figure className="icon-gallery-sizes">
            <div>
              <IconArt icon={gallery.selected} size={64} />
              <IconArt icon={gallery.selected} size={32} />
              <IconArt icon={gallery.selected} size={16} />
            </div>
            <figcaption>{t("icons.sizes")}</figcaption>
          </figure>
          <SettingsError message={gallery.error} />
          <button
            type="button"
            className="icon-gallery-use"
            disabled={inUse || gallery.busy}
            onClick={() => void gallery.use(gallery.selected)}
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
