// Local-first data layer: one IndexedDB database per clinic (Dexie). The UI reads and
// writes here only; the sync engine moves the outbox to the server and pulls updates.
import Dexie, { type Table } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { COLLECTIONS, type CollectionName, type Rec } from "./types";

export interface OutboxItem {
  id: string; // record id
  change_id: string;
  collection: CollectionName;
  op: "upsert" | "delete";
  base_version: number;
  data: Record<string, unknown>;
  status: "pending" | "failed";
  attempts: number;
  error?: string;
  created_at: string;
  label?: string;
}
export interface SyncLog {
  id?: number;
  at: string;
  pushed: number;
  pulled: number;
  conflicts: number;
  errors: number;
  message?: string;
}

class VetDB extends Dexie {
  outbox!: Table<OutboxItem, string>;
  synclog!: Table<SyncLog, number>;
  meta!: Table<{ key: string; value: unknown }, string>;
  constructor(name: string) {
    super(name);
    const stores: Record<string, string> = { outbox: "id, status", synclog: "++id, at", meta: "key" };
    for (const c of COLLECTIONS) stores[c] = "id, updated_at";
    this.version(1).stores(stores);
  }
  col(name: CollectionName): Table<Rec, string> {
    return this.table(name);
  }
}

let current: VetDB | null = null;
export function openLocal(clinicId: string): VetDB {
  if (!current || current.name !== `vetpro_${clinicId}`) current = new VetDB(`vetpro_${clinicId}`);
  return current;
}
export function ldb(): VetDB {
  if (!current) throw new Error("local db not opened");
  return current;
}

export function uuid(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
export function deviceId(): string {
  let d = localStorage.getItem("vet.device");
  if (!d) {
    d = uuid();
    localStorage.setItem("vet.device", d);
  }
  return d;
}

const EMPTY: Rec[] = [];
/** Live list of a collection (non-deleted), newest first. */
export function useCol(name: CollectionName): Rec[] {
  const rows = useLiveQuery(async () => {
    const all = await ldb().col(name).toArray();
    return all.filter((r) => !r.deleted).sort((a, b) => String(b.created_at ?? b._local_at ?? "").localeCompare(String(a.created_at ?? a._local_at ?? "")));
  }, [name]);
  return rows ?? EMPTY;
}
export function useRec(name: CollectionName, id: string | undefined): Rec | undefined | null {
  return useLiveQuery(async () => (id ? (await ldb().col(name).get(id)) ?? null : null), [name, id]);
}
export function useOutbox(): OutboxItem[] {
  return useLiveQuery(() => ldb().outbox.toArray(), []) ?? [];
}
export function byId(rows: Rec[]): Map<string, Rec> {
  return new Map(rows.map((r) => [r.id, r]));
}
