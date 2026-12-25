// Public page link (/p/:token) of each animal — what every printed QR opens, for anyone and without an account.
// Tokens come from the server; the ones already seen are kept on the device so cards can still be printed offline.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError, apiPost, errorText } from "./api";
import type { SharesOut } from "./types";

const KEY = "vet.shares";
const BATCH = 500;

function cached(): Record<string, string> {
  try { return (JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, string>) ?? {}; } catch { return {}; }
}

async function load(ids: string[]): Promise<{ tokens: Record<string, string>; error: string }> {
  const tokens: Record<string, string> = {};
  try {
    for (let i = 0; i < ids.length; i += BATCH) Object.assign(tokens, (await apiPost<SharesOut>("/animals/shares", { ids: ids.slice(i, i + BATCH) })).tokens);
  } catch (e) {
    if (e instanceof ApiError && e.status < 500) return { tokens: {}, error: errorText(e) };
    return { tokens: cached(), error: "" };
  }
  try { localStorage.setItem(KEY, JSON.stringify({ ...cached(), ...tokens })); } catch { /* storage full: online printing still works */ }
  return { tokens, error: "" };
}

export const publicUrl = (token: string) => `${window.location.origin}/p/${token}`;

export function useShareUrls(ids: string[]) {
  const q = useQuery({ queryKey: ["shares", ids], queryFn: () => load(ids), enabled: ids.length > 0, retry: false, networkMode: "always", staleTime: 60_000 });
  return useMemo(() => {
    const tokens = q.data?.tokens ?? {};
    const missing = q.data ? ids.filter((i) => !tokens[i]).length : 0;
    return {
      url: (id: string) => (tokens[id] ? publicUrl(tokens[id]) : ""),
      ready: ids.length === 0 || !!q.data,
      /** why some QR codes are absent; empty when all are there */
      problem: missing ? q.data?.error || `تعذر إنشاء الباركود لعدد ${missing} حيوان. اتصل بالإنترنت وانتظر المزامنة ثم أعد المحاولة.` : "",
    };
  }, [q.data, ids]);
}
