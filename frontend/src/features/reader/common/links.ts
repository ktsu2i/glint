import { openLink } from "../api";

const openableLink = /^\s*(?:https?:\/\/|mailto:)/i;

/** Whether Glint hands this link from a book to the default browser or mail app. */
export function isOpenableLink(url: string): boolean {
  return openableLink.test(url);
}

/** Opens a web or email link from a book outside Glint. */
export function openBookLink(url: string): void {
  openLink(url).catch((reason: unknown) => {
    console.warn("Opening the link failed", reason);
  });
}
