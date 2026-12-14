// Sync engine: pushes the outbox (idempotent, versioned), pulls by server sequence,
// never drops local data before the server confirms it. Runs on reconnect, on a timer
// and shortly after every local save.
import { useSyncExternalStore } from "react";
import { apiGet, apiPost, hasToken } from "./api";
import { deviceId, ldb, uuid, type OutboxItem } from "./localdb";
import type { CollectionName, Conflict, PullOut, PushOut, Rec } from "./types";

export interface SyncState {
  online: boolean;
  syncing: boolean;
  conflicts: number;
  lastSync: string | null;
  lastError: string;
}
let state: SyncState = { online: navigator.onLine, syncing: false, conflicts: 0, lastSync: localStorage.getItem("vet.lastSync"), lastError: "" };
const listeners = new Set<() => void>();
function set(p: Partial<SyncState>) {
  state = { ...state, ...p };
  listeners.forEach((l) => l());
}
export function useSyncState(): SyncState {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => state);
}

const nowIso = () => new Date().toISOString();

/** Save a record locally and queue it for upload. Returns the record id. */
export async function saveRecord(collection: CollectionName, data: Partial<Rec> & Record<string, unknown>, label?: string): Promise<string> {
  const db = ldb();
  const id = (data.id as string) || uuid();
  await db.transaction("rw", db.col(collection), db.outbox, async () => {
    const existing = await db.col(collection).get(id);
    const rec: Rec = { ...(existing ?? {}), ...data, id, version: existing?.version ?? 0, _pending: 1, _local_at: existing?._local_at ?? nowIso() } as Rec;
    if (!rec.created_at) rec.created_at = nowIso();
    await db.col(collection).put(rec);
    const ob = await db.outbox.get(id);
    const clean = Object.fromEntries(Object.entries(rec).filter(([k]) => !k.startsWith("_") && !["version", "seq", "code", "clinic_id"].includes(k)));
    await db.outbox.put({
      id, change_id: uuid(), collection, op: "upsert", base_version: ob ? ob.base_version : existing?.version ?? 0,
      data: clean, status: "pending", attempts: 0, created_at: ob?.created_at ?? nowIso(), label: label ?? ob?.label,
    });
  });
  scheduleSync();
  return id;
}

/** Soft delete / archive (server keeps the record and its history). */
export async function deleteRecord(collection: CollectionName, id: string, label?: string) {
  const db = ldb();
  const existing = await db.col(collection).get(id);
  if (!existing) return;
  await db.col(collection).put({ ...existing, deleted: true, _pending: 1 });
  const ob = await db.outbox.get(id);
  await db.outbox.put({
    id, change_id: uuid(), collection, op: "delete", base_version: ob ? ob.base_version : existing.version,
    data: {}, status: "pending", attempts: 0, created_at: nowIso(), label,
  });
  scheduleSync();
}

let timer: ReturnType<typeof setTimeout> | null = null;
export function scheduleSync(delay = 1200) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void runSync(), delay);
}

let running: Promise<void> | null = null;
export function runSync(force = false): Promise<void> {
  if (running) return running;
  running = doSync(force).finally(() => (running = null));
  return running;
}

async function doSync(force: boolean) {
  if (!navigator.onLine || !hasToken()) return set({ online: navigator.onLine });
  const db = ldb();
  set({ syncing: true, lastError: "" });
  let pushed = 0, pulled = 0, conflicts = 0, errors = 0;
  try {
    const queue = (await db.outbox.toArray()).filter((o) => o.status === "pending" || force || o.attempts < 3);
    for (let i = 0; i < queue.length; i += 50) {
      const batch = queue.slice(i, i + 50);
      const out = await apiPost<PushOut>("/sync/push", {
        device_id: deviceId(),
        changes: batch.map((o) => ({ change_id: o.change_id, collection: o.collection, id: o.id, op: o.op, base_version: o.base_version, data: o.data })),
      });
      for (const r of out.results) {
        const ob = await db.outbox.get(r.id);
        const col = db.col(r.collection as CollectionName);
        if (r.status === "applied" || r.status === "conflict") {
          if (r.status === "conflict") conflicts++;
          else pushed++;
          if (ob && ob.change_id === r.change_id) {
            await db.outbox.delete(r.id);
            if (r.record) await col.put({ ...r.record, _pending: 0 });
          } else if (ob && r.record) {
            // edited again while uploading: keep the newer local edit, rebase it on the server version
            await db.outbox.put({ ...ob, base_version: r.record.version });
            const loc = await col.get(r.id);
            if (loc) await col.put({ ...loc, version: r.record.version, code: r.record.code });
          }
        } else if (ob && ob.change_id === r.change_id) {
          errors++;
          await db.outbox.put({ ...ob, status: "failed", attempts: ob.attempts + 1, error: r.message });
        }
      }
    }
    const since = ((await db.meta.get("seq"))?.value as number) ?? 0;
    const pull = await apiGet<PullOut>(`/sync/pull?since=${since}`);
    const pendingIds = new Set((await db.outbox.toArray()).map((o) => o.id));
    for (const [c, rows] of Object.entries(pull.records)) {
      const fresh = rows.filter((r) => !pendingIds.has(r.id)).map((r) => ({ ...r, _pending: 0 }));
      pulled += fresh.length;
      if (fresh.length) await db.col(c as CollectionName).bulkPut(fresh);
    }
    await db.meta.put({ key: "seq", value: pull.seq });
    const open = await apiGet<Conflict[]>("/sync/conflicts");
    const at = nowIso();
    localStorage.setItem("vet.lastSync", at);
    set({ lastSync: at, conflicts: open.length });
    if (pushed || pulled || conflicts || errors) await db.synclog.add({ at, pushed, pulled, conflicts, errors });
  } catch (e) {
    set({ lastError: e instanceof Error ? e.message : "فشل المزامنة" });
    await db.synclog.add({ at: nowIso(), pushed, pulled, conflicts, errors: errors + 1, message: "تعذر الوصول إلى الخادم" });
  } finally {
    set({ syncing: false, online: navigator.onLine });
  }
}

export async function retryItem(o: OutboxItem) {
  await ldb().outbox.put({ ...o, status: "pending", attempts: 0, error: undefined });
  await runSync(true);
}
/** Drop a queued change the server keeps rejecting; restores the server copy on next pull. */
export async function discardItem(o: OutboxItem) {
  const db = ldb();
  await db.outbox.delete(o.id);
  await db.meta.put({ key: "seq", value: 0 });
  const loc = await db.col(o.collection).get(o.id);
  if (loc && !loc.version) await db.col(o.collection).delete(o.id);
  await runSync();
}

let started = false;
export function startSyncLoop() {
  if (started) return;
  started = true;
  window.addEventListener("online", () => { set({ online: true }); void runSync(); });
  window.addEventListener("offline", () => set({ online: false }));
  setInterval(() => void runSync(), 25000);
  void runSync();
}
