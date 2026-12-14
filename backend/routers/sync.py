"""Offline-first sync engine: idempotent versioned push, seq-based pull, conflict log."""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from pymongo import ReturnDocument

from lib.auth import audit, current_member, has_perm, member_name, now_iso, require_perm
from lib.db import db
from lib.platform import COLLECTION_FEATURE, effective_features
from models.schemas import Change, ChangeResult, Conflict, PullOut, PushIn, PushOut, ResolveIn

router = APIRouter()

COLLECTIONS = ["owners", "animals", "visits", "vaccinations", "prescriptions", "products",
               "stock_moves", "invoices", "payments", "expenses", "attachments"]
FINANCIAL = {"invoices", "payments", "expenses"}
CODES = {"owners": ("O", 4), "animals": ("A", 5), "visits": ("V", 5), "prescriptions": ("RX", 5),
         "invoices": ("INV", 5), "vaccinations": ("VAC", 5), "products": ("P", 4)}
META = {"_id", "id", "clinic_id", "version", "seq", "code", "updated_at", "updated_by", "created_at",
        "created_by", "last_change_id", "device_id", "is_demo"}


async def next_counter(key: str) -> int:
    doc = await db.counters.find_one_and_update({"_id": key}, {"$inc": {"n": 1}}, upsert=True,
                                                return_document=ReturnDocument.AFTER)
    return doc["n"]


async def next_seq(clinic_id: str) -> int:
    return await next_counter(f"seq:{clinic_id}")


async def apply_stock(member: dict, product_id: str, delta: float, move_type: str, ref: str, device_id: str):
    """Server-authoritative quantity change; the sale/return move is logged for the movement history."""
    cid = member["clinic_id"]
    if not await db.products.find_one({"id": product_id, "clinic_id": cid}, {"_id": 1}):
        return
    await db.products.update_one({"id": product_id, "clinic_id": cid},
                                 {"$inc": {"quantity": delta}, "$set": {"seq": await next_seq(cid), "updated_at": now_iso()}})
    await db.stock_moves.insert_one({
        "id": str(uuid.uuid4()), "clinic_id": cid, "product_id": product_id, "type": move_type, "qty": delta,
        "ref": ref, "date": now_iso()[:10], "version": 1, "seq": await next_seq(cid), "created_at": now_iso(),
        "created_by": member_name(member), "updated_at": now_iso(), "device_id": device_id, "server_generated": True,
    })


async def insert_record(member: dict, collection: str, rid: str, data: dict, device_id: str = "", change_id: str = "", extra: dict | None = None) -> dict:
    cid = member["clinic_id"]
    now = now_iso()
    doc = {**data, **(extra or {}), "id": rid, "clinic_id": cid, "version": 1, "created_at": now,
           "created_by": member_name(member), "updated_at": now, "updated_by": member_name(member),
           "device_id": device_id, "last_change_id": change_id, "seq": await next_seq(cid)}
    if collection in CODES:
        prefix, width = CODES[collection]
        key = f"{collection}:{cid}"
        if collection == "invoices" and doc.get("type") == "products":  # product-sales invoices have their own series
            prefix, key = "PS", f"invoices_products:{cid}"
        doc["code"] = f"{prefix}-{str(await next_counter(key)).zfill(width)}"
    await db[collection].insert_one(dict(doc))
    if collection == "invoices" and doc.get("status") != "cancelled":
        for it in doc.get("items", []) or []:
            if it.get("product_id") and float(it.get("qty") or 0) > 0:
                await apply_stock(member, it["product_id"], -float(it["qty"]), "sale", doc["code"], device_id)
    if collection == "stock_moves" and doc.get("product_id"):
        q = float(doc.get("qty") or 0)
        await db.products.update_one({"id": doc["product_id"], "clinic_id": cid},
                                     {"$inc": {"quantity": q}, "$set": {"seq": await next_seq(cid)}})
    doc.pop("last_change_id", None)
    return doc


async def apply_change(member: dict, device_id: str, ch: Change) -> ChangeResult:
    base = {"change_id": ch.change_id, "id": ch.id, "collection": ch.collection}
    if ch.collection not in COLLECTIONS:
        return ChangeResult(**base, status="error", message="مجموعة غير معروفة")
    col = db[ch.collection]
    existing = await col.find_one({"id": ch.id}, {"_id": 0})
    if existing and existing["clinic_id"] != member["clinic_id"]:
        return ChangeResult(**base, status="forbidden", message="السجل لا يخص هذه العيادة")
    if existing and existing.get("last_change_id") == ch.change_id:  # retried request: already applied
        existing.pop("last_change_id", None)
        return ChangeResult(**base, status="applied", record=existing)
    need = "delete" if ch.op == "delete" else ("edit" if existing else "create")
    if not has_perm(member, need) or (ch.collection in FINANCIAL and not has_perm(member, "invoices")):
        return ChangeResult(**base, status="forbidden", message="ليست لديك صلاحية لهذا الإجراء")
    feat = COLLECTION_FEATURE.get(ch.collection)
    if feat and not (member.get("_features") or {}).get(feat, True):
        return ChangeResult(**base, status="forbidden", message="هذه الميزة غير مفعّلة لحساب عيادتك")
    data = {k: v for k, v in ch.data.items() if k not in META and not k.startswith("_")}

    if not existing:
        if ch.op == "delete":
            return ChangeResult(**base, status="applied")
        doc = await insert_record(member, ch.collection, ch.id, data, device_id, ch.change_id)
        await audit(member, "create", ch.collection, ch.id, doc.get("code", ""), device_id)
        return ChangeResult(**base, status="applied", record=doc)

    if ch.base_version != existing["version"]:
        await db.conflicts.insert_one({
            "id": str(uuid.uuid4()), "clinic_id": member["clinic_id"], "collection": ch.collection,
            "record_id": ch.id, "code": existing.get("code", ""), "device_id": device_id,
            "user_name": member_name(member), "created_at": now_iso(), "local_data": data,
            "server_data": {k: v for k, v in existing.items() if k != "last_change_id"}, "resolved": False,
        })
        await audit(member, "conflict", ch.collection, ch.id, existing.get("code", ""), device_id)
        existing.pop("last_change_id", None)
        return ChangeResult(**base, status="conflict", message="تعارض: السجل عُدّل من جهاز آخر", record=existing)

    updated = await update_record(member, ch.collection, existing, data if ch.op == "upsert" else {"deleted": True}, device_id, ch.change_id)
    await audit(member, "delete" if ch.op == "delete" else "update", ch.collection, ch.id, existing.get("code", ""), device_id)
    return ChangeResult(**base, status="applied", record=updated)


async def update_record(member: dict, collection: str, existing: dict, data: dict, device_id: str, change_id: str) -> dict:
    if collection == "products":
        data.pop("quantity", None)  # quantity only moves through stock movements
    await db.history.insert_one({"id": str(uuid.uuid4()), "clinic_id": member["clinic_id"], "collection": collection,
                                 "record_id": existing["id"], "snapshot": existing, "at": now_iso(),
                                 "by": member_name(member)})
    upd = {**data, "version": existing["version"] + 1, "seq": await next_seq(member["clinic_id"]),
           "updated_at": now_iso(), "updated_by": member_name(member), "device_id": device_id, "last_change_id": change_id}
    await db[collection].update_one({"id": existing["id"]}, {"$set": upd})
    if collection == "invoices" and existing.get("status") != "cancelled" and data.get("status") == "cancelled":
        for it in existing.get("items", []) or []:
            if it.get("product_id") and float(it.get("qty") or 0) > 0:
                await apply_stock(member, it["product_id"], float(it["qty"]), "return", existing.get("code", ""), device_id)
    merged = {**existing, **upd}
    merged.pop("last_change_id", None)
    return merged


def visible_collections(member: dict) -> list[str]:
    return [c for c in COLLECTIONS if c not in FINANCIAL or has_perm(member, "invoices")]


@router.post("/sync/push", response_model=PushOut)
async def push(body: PushIn, member: dict = Depends(require_perm("view"))):
    results = []
    clinic = await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0}) or {}
    member = {**member, "_features": await effective_features(clinic)}
    for ch in body.changes:
        try:
            results.append(await apply_change(member, body.device_id, ch))
        except Exception as exc:  # one bad change must not block the batch; it stays queued client-side
            results.append(ChangeResult(change_id=ch.change_id, id=ch.id, collection=ch.collection, status="error", message=str(exc)[:200]))
    return PushOut(results=results)


@router.get("/sync/pull", response_model=PullOut)
async def pull(since: int = 0, member: dict = Depends(require_perm("view"))):
    cid = member["clinic_id"]
    seq = ((await db.counters.find_one({"_id": f"seq:{cid}"})) or {}).get("n", 0)
    records = {}
    for c in visible_collections(member):
        records[c] = await db[c].find({"clinic_id": cid, "seq": {"$gt": since, "$lte": seq}},
                                      {"_id": 0, "last_change_id": 0}).sort("seq", 1).to_list(20000)
    return PullOut(seq=seq, records=records)


@router.get("/sync/conflicts", response_model=list[Conflict])
async def list_conflicts(member: dict = Depends(require_perm("view"))):
    return await db.conflicts.find({"clinic_id": member["clinic_id"], "resolved": False}, {"_id": 0}).sort("created_at", -1).to_list(200)


@router.post("/sync/conflicts/{conflict_id}/resolve", response_model=Conflict)
async def resolve_conflict(conflict_id: str, body: ResolveIn, member: dict = Depends(require_perm("edit"))):
    c = await db.conflicts.find_one({"id": conflict_id, "clinic_id": member["clinic_id"]}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="غير موجود")
    if body.resolution == "mine":
        existing = await db[c["collection"]].find_one({"id": c["record_id"], "clinic_id": member["clinic_id"]}, {"_id": 0})
        if existing:
            await update_record(member, c["collection"], existing, dict(c["local_data"]), "conflict-resolution", str(uuid.uuid4()))
    await db.conflicts.update_one({"id": conflict_id}, {"$set": {"resolved": True, "resolution": body.resolution}})
    await audit(member, f"resolve:{body.resolution}", c["collection"], c["record_id"], c.get("code", ""))
    c["resolved"] = True
    return c
