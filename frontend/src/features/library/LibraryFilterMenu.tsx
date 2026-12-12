import { Fragment } from "react";
import { Menu } from "@base-ui/react/menu";
import { CheckIcon, FunnelSimpleIcon, XIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { BookSummary } from "../../shared/api/books";
import {
  countBooks,
  isFiltered,
  libraryFormatFilters,
  libraryStatusFilters,
  noLibraryFilter,
  type LibraryFilter,
} from "./libraryFilter";

type LibraryFilterMenuProps = {
  /** The books on the current shelf, before the filter. */
  books: readonly BookSummary[];
  filter: LibraryFilter;
  onFilterChange: (filter: LibraryFilter) => void;
};

/** The labels of the filter's narrowing choices, in menu order; empty when nothing is narrowed. */
export function useFilterLabels(filter: LibraryFilter): string[] {
  const { t } = useTranslation();
  const labels: string[] = [];
  if (filter.status !== "all") {
    labels.push(t(`libraryFilter.${filter.status}`));
  }
  if (filter.format !== "all") {
    labels.push(t(`libraryFilter.${filter.format}`));
  }
  return labels;
}

export function LibraryFilterMenu({ books, filter, onFilterChange }: LibraryFilterMenuProps) {
  const { t } = useTranslation();
  const labels = useFilterLabels(filter);
  const filtered = isFiltered(filter);
  const label = filtered
    ? t("libraryFilter.openFiltered", { filters: labels.join(t("libraryFilter.separator")) })
    : t("libraryFilter.open");
  const groups = [
    {
      key: "status" as const,
      heading: t("libraryFilter.status"),
      values: libraryStatusFilters,
    },
    {
      key: "format" as const,
      heading: t("libraryFilter.format"),
      values: libraryFormatFilters,
    },
  ];

  return (
    <Menu.Root>
      <Menu.Trigger
        className={filtered ? "glass-button library-filter-button is-filtered" : "glass-button"}
        aria-label={label}
        title={label}
      >
        <FunnelSimpleIcon size={17} weight={filtered ? "fill" : "regular"} aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className="book-menu-positioner" align="end" sideOffset={6}>
          <Menu.Popup className="book-menu glass">
            {groups.map((group, index) => (
              <Fragment key={group.key}>
                {index > 0 && <Menu.Separator className="book-menu-separator" />}
                <Menu.RadioGroup
                  value={filter[group.key]}
                  onValueChange={(value: LibraryFilter[typeof group.key]) =>
                    onFilterChange({ ...filter, [group.key]: value })
                  }
                >
                  <Menu.GroupLabel className="book-menu-label">{group.heading}</Menu.GroupLabel>
                  {group.values.map((value) => {
                    const optionLabel =
                      value === "all" ? t("libraryFilter.any") : t(`libraryFilter.${value}`);
                    const count = countBooks(books, { ...filter, [group.key]: value });
                    return (
                      <Menu.RadioItem
                        key={value}
                        value={value}
                        className="book-menu-item"
                        aria-label={t("library.itemLabel", { label: optionLabel, count })}
                      >
                        <span className="book-menu-check" aria-hidden="true">
                          <Menu.RadioItemIndicator>
                            <CheckIcon size={13} weight="bold" />
                          </Menu.RadioItemIndicator>
                        </span>
                        <span className="library-filter-option">{optionLabel}</span>
                        <span className="library-filter-count" aria-hidden="true">
                          {count}
                        </span>
                      </Menu.RadioItem>
                    );
                  })}
                </Menu.RadioGroup>
              </Fragment>
            ))}
            {filtered && (
              <>
                <Menu.Separator className="book-menu-separator" />
                <Menu.Item
                  className="book-menu-item"
                  onClick={() => onFilterChange(noLibraryFilter)}
                >
                  <XIcon size={14} aria-hidden="true" />
                  {t("libraryFilter.clear")}
                </Menu.Item>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
