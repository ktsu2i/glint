export type ZoomKey = "in" | "out" | "fit-page" | "fit-width";

// Cmd/Ctrl with +, -, 0, and 2 zooms the page. On a JIS keyboard + is Shift+;, and browsers
// also take Cmd+; for zooming in there, so ; counts as + too.
export function zoomKey(event: KeyboardEvent): ZoomKey | null {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) {
    return null;
  }
  switch (event.key) {
    case "+":
    case "=":
    case ";":
      return "in";
    case "-":
      return "out";
    case "0":
      return "fit-page";
    case "2":
      return "fit-width";
    default:
      return null;
  }
}
