export type BookFormat = "pdf" | "epub";

export type BindingDirection = "ltr" | "rtl";

export type PageLayout = "single" | "spread";

type CoverStatus = "pending" | "ready" | "failed";

type EpubSpineItem = {
  index: number;
  id: string;
  href: string;
  mediaType: string;
  title: string;
};

export type BookFile = {
  id: string;
  title: string;
  name: string;
  url: string;
  format?: BookFormat;
  size: number;
  initialPage: number;
  initialCfi?: string;
  bindingDirection?: BindingDirection;
  // Empty when a PDF follows the default layout from the settings.
  pageLayout?: PageLayout | "";
  indexedPageCount: number;
  nextSegment: number;
  coverStatus: CoverStatus;
  spineItems?: EpubSpineItem[];
};

export type BookSummary = {
  id: string;
  title: string;
  fileName: string;
  format?: BookFormat;
  size: number;
  pageCount: number;
  lastPage: number;
  importedAt: string;
  lastOpenedAt: string;
  coverUrl: string;
  coverStatus: CoverStatus;
  available: boolean;
};

export type BookSearchResult = {
  pageNumber: number;
  location: string;
  headingPath: string;
  excerpt: string;
  matchCount: number;
};
