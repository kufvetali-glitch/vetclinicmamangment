// Who is signed in, for which clinic, with which permissions. Cached locally so the
// app opens offline; the server re-checks every permission on every request.
import { createContext, useContext } from "react";
import { queryClient } from "./queryClient";
import { setTokenGetter } from "./api";
import type { MeOut, Perm, Prefs } from "./types";

export interface SessionCtx {
  me: MeOut;
  offline: boolean;
  can: (p: Perm) => boolean;
  /** clinic feature flag set by the platform admin (missing = on for older cached sessions) */
  has: (f: string) => boolean;
  signOut: () => Promise<void>;
  openAccount?: () => void;
}
export const Session = createContext<SessionCtx | null>(null);
export function useSession(): SessionCtx {
  const s = useContext(Session);
  if (!s) throw new Error("no session");
  return s;
}

const KEY = "vet.me";
export function cacheMe(me: MeOut) {
  try {
    localStorage.setItem(KEY, JSON.stringify(me));
  } catch { // the device's storage is full: keep the sign-in working offline without the booklet's pictures
    const card = me.clinic?.vaccine_card;
    try { localStorage.setItem(KEY, JSON.stringify(card ? { ...me, clinic: { ...me.clinic, vaccine_card: { ...card, luxe: null } } } : me)); } catch { localStorage.removeItem(KEY); }
  }
}
export function cachedMe(): MeOut | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null") as MeOut | null;
    return v?.member && v.clinic ? v : null;
  } catch {
    return null;
  }
}
export function clearSession() {
  localStorage.removeItem(KEY);
  localStorage.removeItem("vet.shares");
  setTokenGetter(null);
  queryClient.clear();
}

export const DEFAULT_PREFS: Required<Omit<Prefs, "pinned" | "display_name">> = {
  secondary: "#0284C7", background: "#F3F5FA", dark: false, sidebar: "full", dashboard: "detailed",
};
/** Personal display settings. The main colour is not one of them: it belongs to the clinic (lib/look.ts). */
export function applyPrefs(p: Prefs | undefined) {
  const r = document.documentElement;
  const v = { ...DEFAULT_PREFS, ...(p ?? {}) };
  r.classList.toggle("dark", !!v.dark);
  r.style.setProperty("--brand2", v.secondary);
  r.style.setProperty("--chart-2", v.secondary);
  if (v.dark) r.style.removeProperty("--background");
  else r.style.setProperty("--background", v.background);
}
