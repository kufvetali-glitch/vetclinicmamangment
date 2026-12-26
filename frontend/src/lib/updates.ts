// An app left open keeps running the version it started with: offer the new one once it is on the site.
import { toast } from "sonner";

const bundleOf = (doc: Document) => doc.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute("src");
const EVERY = 10 * 60_000;

export function watchForUpdates() {
  const mine = bundleOf(document);
  if (!mine) return; // development build
  let last = 0;
  const check = async () => {
    if (document.visibilityState !== "visible" || !navigator.onLine || Date.now() - last < 30_000) return;
    last = Date.now();
    try {
      const res = await fetch("/", { cache: "no-store" });
      const now = res.ok ? bundleOf(new DOMParser().parseFromString(await res.text(), "text/html")) : null;
      // the person presses the button, so a form being filled in is never lost
      if (now && now !== mine) toast.info("وصلت نسخة جديدة من التطبيق", { id: "app-update", duration: Infinity, action: { label: "تحديث", onClick: () => window.location.reload() } });
    } catch { /* offline: try again later */ }
  };
  document.addEventListener("visibilitychange", check);
  window.addEventListener("online", check);
  window.setInterval(check, EVERY);
}
