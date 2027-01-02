const openableLink = /^\s*(?:https?:\/\/|mailto:)/i;

/** Whether a link from a book may leave the app. Same rule as the desktop reader. */
export function isOpenableLink(url: string): boolean {
  return openableLink.test(url);
}
