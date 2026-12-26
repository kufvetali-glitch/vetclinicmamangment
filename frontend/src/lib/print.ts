// Printing. The Android app shows the site in a WebView, which ignores window.print() and has no tabs,
// so there the app's own PagePrint plugin prints the page, and print pages open in place with a way back.
interface PagePrint { print: (o: { name: string; width: number; height: number; margins: boolean; duplex: boolean }) => Promise<void> }
type Shell = Window & { Capacitor?: { Plugins?: { PagePrint?: PagePrint } } };

/** Inside an Android app's WebView rather than a browser. */
export const inWebView = /; wv\)/.test(navigator.userAgent);
const plugin = () => (window as Shell).Capacitor?.Plugins?.PagePrint;
/** False in a WebView that cannot print: Android app versions before 1.5.0, or a page opened inside another app. */
export const canPrint = () => !inWebView || !!plugin();

/** Prints the current page. Its size comes from the page's PageSize, else A4 with margins. */
export function printPage() {
  const p = plugin();
  if (!inWebView || !p) { window.print(); return; }
  const s = document.querySelector<HTMLStyleElement>("style[data-page-w]")?.dataset;
  const width = Number(s?.pageW) || 210, height = Number(s?.pageH) || 297;
  void p.print({ name: document.title.split(" | ")[0], width, height, margins: !s, duplex: !!document.querySelector("[data-print-duplex]") });
}

/** Opens a /print page: in a new tab, or in place inside the Android app. */
export function openPrint(path: string) {
  if (!inWebView) { window.open(path, "_blank"); return; }
  window.history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}
