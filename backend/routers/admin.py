"""Platform-admin console: approve/suspend clinics, set subscription expiry, per-clinic features (built-in + custom),
manage any clinic's members, delete accounts (soft or permanent), and manage platform admins. Every action is audited."""

import os
import uuid

import requests
from fastapi import APIRouter, Depends, HTTPException
from starlette.concurrency import run_in_threadpool

from lib.auth import PERMISSIONS, current_identity, member_name, now_iso
from lib.db import db
from lib.platform import FEATURES, clinic_state, custom_features, effective_features, require_platform_admin, root_admins
from datetime import date, timedelta

from lib.dates import today_iso
from models.schemas import (AdminClinic, AdminClinicPatch, AdminEntry, AdminIn, AdminMemberPatch, AdminOk, AdminOverview, AdminStats,
                            ExpiringClinic, FeatureDef, FeatureIn, Member, Plan, PlanIn, PlanStat, PlatformAuditEntry, RenewalRequest)
from routers.sync import COLLECTIONS

router = APIRouter(prefix="/admin")


async def admin(identity: dict = Depends(current_identity)) -> dict:
    return await require_platform_admin(identity)


async def paudit(who: dict, action: str, target: str, detail: str = ""):
    await db.platform_audit.insert_one({"id": str(uuid.uuid4()), "at": now_iso(), "admin": who["email"], "action": action, "target": target, "detail": detail})


def _delete_clerk_user(user_id: str) -> None:
    r = requests.delete(f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
                        headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"})
    if r.status_code not in (200, 404):
        r.raise_for_status()


async def _clinic(cid: str) -> dict:
    c = await db.clinics.find_one({"id": cid}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="العيادة غير موجودة")
    return c


async def _admin_clinic(c: dict, custom: list[dict]) -> AdminClinic:
    owner = await db.members.find_one({"clinic_id": c["id"], "role": "owner"}, {"_id": 0}) or {}
    live = {"clinic_id": c["id"], "deleted": {"$ne": True}}
    return AdminClinic(
        id=c["id"], name=c.get("name", ""), governorate=c.get("governorate", ""), phone=c.get("phone", ""), created_at=c.get("created_at", ""),
        status=c.get("status") or "active", state=clinic_state(c), expires_at=c.get("expires_at", "") or "",
        features=await effective_features(c, custom), owner_email=owner.get("email", ""), owner_name=member_name(owner) if owner else "",
        members=await db.members.count_documents({"clinic_id": c["id"]}), animals=await db.animals.count_documents(live),
        invoices=await db.invoices.count_documents(live), plan_name=c.get("plan_name", ""),
        renewal_pending=bool(await db.renewal_requests.find_one({"clinic_id": c["id"], "status": "pending"})))


@router.get("/overview", response_model=AdminOverview)
async def overview(who: dict = Depends(admin)):
    custom = await custom_features()
    clinics = [await _admin_clinic(c, custom) async for c in db.clinics.find({}, {"_id": 0}).sort("created_at", -1)]
    roots = root_admins()
    admins = [AdminEntry(email=e, root=True) for e in sorted(roots)]
    admins += [AdminEntry(email=a["email"], added_by=a.get("added_by", ""), created_at=a.get("created_at", ""))
               async for a in db.platform_admins.find({}, {"_id": 0}).sort("created_at", 1) if a["email"] not in roots]
    feats = [FeatureDef(key=k, label=v, builtin=True) for k, v in FEATURES.items()]
    feats += [FeatureDef(key=f["key"], label=f["label"], description=f.get("description", "")) for f in custom]
    renewals = [RenewalRequest(**r) for r in await db.renewal_requests.find({"status": "pending"}, {"_id": 0}).sort("at", -1).to_list(200)]
    return AdminOverview(clinics=clinics, admins=admins, features=feats, plans=await _plans(), renewals=renewals, me=who["email"])


@router.patch("/clinics/{clinic_id}", response_model=AdminClinic)
async def patch_clinic(clinic_id: str, body: AdminClinicPatch, who: dict = Depends(admin)):
    c = await _clinic(clinic_id)
    upd: dict = {}
    if body.status is not None:
        upd["status"] = body.status
    if body.expires_at is not None:
        upd["expires_at"] = body.expires_at
    if body.features is not None:
        known = set(FEATURES) | {f["key"] for f in await custom_features()}
        upd["features"] = {**(c.get("features") or {}), **{k: bool(v) for k, v in body.features.items() if k in known}}
    if upd:
        await db.clinics.update_one({"id": clinic_id}, {"$set": upd})
        if "expires_at" in upd:
            await _close_renewals(clinic_id)
        await paudit(who, "update_clinic", clinic_id, ", ".join(f"{k}={v}" for k, v in upd.items() if k != "features") or "features")
    return await _admin_clinic(await _clinic(clinic_id), await custom_features())


@router.delete("/clinics/{clinic_id}", response_model=AdminOk)
async def delete_clinic(clinic_id: str, mode: str = "soft", confirm: str = "", who: dict = Depends(admin)):
    c = await _clinic(clinic_id)
    if mode == "soft":  # account closed, data kept, restorable by setting status back to active
        await db.clinics.update_one({"id": clinic_id}, {"$set": {"status": "deleted", "deleted_at": now_iso()}})
        await paudit(who, "soft_delete_clinic", clinic_id, c.get("name", ""))
        return AdminOk(detail="تم حذف الحساب مع الاحتفاظ بالبيانات")
    if mode != "hard":
        raise HTTPException(status_code=422, detail="نوع الحذف غير صحيح")
    if confirm.strip() != c.get("name", "").strip():
        raise HTTPException(status_code=422, detail="اكتب اسم العيادة بالضبط لتأكيد الحذف النهائي")
    members = await db.members.find({"clinic_id": clinic_id}, {"_id": 0}).to_list(500)
    if any(m["email"].lower() == who["email"].lower() for m in members):
        raise HTTPException(status_code=409, detail="لا يمكنك حذف العيادة التي تنتمي إليها نهائياً")
    for col in [*COLLECTIONS, "audit_logs", "conflicts", "reminder_log", "shares", "expiry_log"]:
        await db[col].delete_many({"clinic_id": clinic_id})
    for m in members:
        if m.get("user_id") and not m["email"].lower() in root_admins():
            try:
                await run_in_threadpool(_delete_clerk_user, m["user_id"])
            except requests.RequestException:
                pass  # the app-side data is gone either way; the sign-in account can be removed later
    await db.members.delete_many({"clinic_id": clinic_id})
    await db.clinics.delete_one({"id": clinic_id})
    await paudit(who, "hard_delete_clinic", clinic_id, c.get("name", ""))
    return AdminOk(detail="تم حذف الحساب وكل بياناته نهائياً")


@router.get("/clinics/{clinic_id}/members", response_model=list[Member])
async def clinic_members(clinic_id: str, who: dict = Depends(admin)):
    await _clinic(clinic_id)
    return [Member(**m) for m in await db.members.find({"clinic_id": clinic_id}, {"_id": 0}).to_list(500)]


@router.patch("/members/{member_id}", response_model=Member)
async def patch_member(member_id: str, body: AdminMemberPatch, who: dict = Depends(admin)):
    m = await db.members.find_one({"id": member_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="الحساب غير موجود")
    upd: dict = {}
    if body.role is not None:
        upd["role"] = body.role
    if body.permissions is not None:
        upd["permissions"] = [p for p in body.permissions if p in PERMISSIONS]
    if body.status is not None:
        if not m.get("user_id") and body.status == "active":
            raise HTTPException(status_code=409, detail="لم يسجّل هذا الموظف دخوله بعد")
        upd["status"] = body.status
    if upd:
        await db.members.update_one({"id": member_id}, {"$set": upd})
        await paudit(who, "update_member", member_id, f"{m['email']}: " + ", ".join(f"{k}={v}" for k, v in upd.items()))
    return Member(**await db.members.find_one({"id": member_id}, {"_id": 0}))


@router.delete("/members/{member_id}", response_model=AdminOk)
async def delete_member(member_id: str, mode: str = "soft", who: dict = Depends(admin)):
    m = await db.members.find_one({"id": member_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="الحساب غير موجود")
    if m["role"] == "owner":
        raise HTTPException(status_code=409, detail="مالك العيادة يُحذف بحذف حساب العيادة نفسه")
    if mode == "soft":
        await db.members.update_one({"id": member_id}, {"$set": {"status": "disabled"}})
        await paudit(who, "disable_member", member_id, m["email"])
        return AdminOk(detail="تم إيقاف الحساب مع الاحتفاظ ببياناته")
    if m.get("user_id") and m["email"].lower() not in root_admins():
        try:
            await run_in_threadpool(_delete_clerk_user, m["user_id"])
        except requests.RequestException:
            raise HTTPException(status_code=502, detail="تعذر حذف حساب الدخول، حاول لاحقاً")
    await db.members.delete_one({"id": member_id})
    await paudit(who, "delete_member", member_id, m["email"])
    return AdminOk(detail="تم حذف الحساب نهائياً")


@router.post("/admins", response_model=AdminEntry)
async def add_admin(body: AdminIn, who: dict = Depends(admin)):
    email = body.email.strip().lower()
    if email in root_admins() or await db.platform_admins.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="هذا البريد أدمن مسبقاً")
    doc = {"email": email, "added_by": who["email"], "created_at": now_iso()}
    await db.platform_admins.insert_one(dict(doc))
    await paudit(who, "add_admin", email)
    return AdminEntry(**doc)


@router.delete("/admins/{email}", response_model=AdminOk)
async def remove_admin(email: str, who: dict = Depends(admin)):
    email = email.strip().lower()
    if email in root_admins():
        raise HTTPException(status_code=409, detail="لا يمكن إزالة الأدمن الأساسي")
    if email == who["email"].lower():
        raise HTTPException(status_code=409, detail="لا يمكنك إزالة نفسك")
    r = await db.platform_admins.delete_one({"email": email})
    if not r.deleted_count:
        raise HTTPException(status_code=404, detail="غير موجود")
    await paudit(who, "remove_admin", email)
    return AdminOk()


@router.post("/features", response_model=FeatureDef)
async def add_feature(body: FeatureIn, who: dict = Depends(admin)):
    if body.key in FEATURES or await db.platform_features.find_one({"key": body.key}):
        raise HTTPException(status_code=409, detail="هذا المفتاح مستخدم")
    await db.platform_features.insert_one({**body.model_dump(), "created_at": now_iso(), "created_by": who["email"]})
    await paudit(who, "add_feature", body.key, body.label)
    return FeatureDef(**body.model_dump())


@router.delete("/features/{key}", response_model=AdminOk)
async def delete_feature(key: str, who: dict = Depends(admin)):
    if key in FEATURES:
        raise HTTPException(status_code=409, detail="لا يمكن حذف ميزة أساسية")
    r = await db.platform_features.delete_one({"key": key})
    if not r.deleted_count:
        raise HTTPException(status_code=404, detail="غير موجودة")
    await db.clinics.update_many({}, {"$unset": {f"features.{key}": ""}})
    await paudit(who, "delete_feature", key)
    return AdminOk()


DEFAULT_PLANS = [
    {"name": "أساسية", "days": 30, "price": 0, "description": "عيادة صغيرة: السجلات الطبية والفواتير والمخزون",
     "features": {"invoices": True, "finance": False, "inventory": True, "reports": False, "staff": False, "reminders": True,
                  "vaccine_card": True, "share": True, "integrations": False}},
    {"name": "متقدمة", "days": 365, "price": 0, "description": "كل المميزات لمدة سنة",
     "features": {k: True for k in FEATURES}},
]


async def _plans() -> list[Plan]:
    if not await db.platform_plans.count_documents({}):  # first use: create the two ready-made plans
        for i, p in enumerate(DEFAULT_PLANS):
            await db.platform_plans.insert_one({"id": str(uuid.uuid4()), **p, "order": i, "created_at": now_iso()})
    return [Plan(**p) for p in await db.platform_plans.find({}, {"_id": 0}).sort([("order", 1), ("created_at", 1)]).to_list(100)]


async def _close_renewals(clinic_id: str) -> None:
    await db.renewal_requests.update_many({"clinic_id": clinic_id, "status": "pending"}, {"$set": {"status": "done", "done_at": now_iso()}})


async def _known(features: dict) -> dict:
    known = set(FEATURES) | {f["key"] for f in await custom_features()}
    return {k: bool(v) for k, v in features.items() if k in known}


@router.post("/plans", response_model=Plan)
async def add_plan(body: PlanIn, who: dict = Depends(admin)):
    doc = {"id": str(uuid.uuid4()), **body.model_dump(), "features": await _known(body.features), "order": 99, "created_at": now_iso()}
    await db.platform_plans.insert_one(dict(doc))
    await paudit(who, "add_plan", doc["id"], body.name)
    return Plan(**doc)


@router.put("/plans/{plan_id}", response_model=Plan)
async def edit_plan(plan_id: str, body: PlanIn, who: dict = Depends(admin)):
    r = await db.platform_plans.update_one({"id": plan_id}, {"$set": {**body.model_dump(), "features": await _known(body.features)}})
    if not r.matched_count:
        raise HTTPException(status_code=404, detail="الباقة غير موجودة")
    await paudit(who, "edit_plan", plan_id, body.name)
    return Plan(**await db.platform_plans.find_one({"id": plan_id}, {"_id": 0}))


@router.delete("/plans/{plan_id}", response_model=AdminOk)
async def delete_plan(plan_id: str, who: dict = Depends(admin)):
    p = await db.platform_plans.find_one({"id": plan_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="الباقة غير موجودة")
    await db.platform_plans.delete_one({"id": plan_id})
    await paudit(who, "delete_plan", plan_id, p["name"])
    return AdminOk()


@router.post("/clinics/{clinic_id}/apply-plan/{plan_id}", response_model=AdminClinic)
async def apply_plan(clinic_id: str, plan_id: str, who: dict = Depends(admin)):
    """One click: plan features replace the clinic's, subscription extended by the plan length (from today or the current end
    if still running), clinic activated, pending renewal requests closed."""
    c = await _clinic(clinic_id)
    p = await db.platform_plans.find_one({"id": plan_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="الباقة غير موجودة")
    today = today_iso()
    start = c["expires_at"] if c.get("expires_at") and c["expires_at"] > today else today
    expires = (date.fromisoformat(start) + timedelta(days=int(p["days"]))).isoformat()
    custom = await custom_features()
    feats = {k: bool(p["features"].get(k, False)) for k in [*FEATURES, *(f["key"] for f in custom)]}
    await db.clinics.update_one({"id": clinic_id}, {"$set": {"features": feats, "expires_at": expires, "status": "active",
                                                            "plan_id": plan_id, "plan_name": p["name"]}})
    await _close_renewals(clinic_id)
    await paudit(who, "apply_plan", clinic_id, f"{p['name']} حتى {expires}")
    return await _admin_clinic(await _clinic(clinic_id), custom)


@router.get("/audit", response_model=list[PlatformAuditEntry])
async def admin_audit(limit: int = 300, who: dict = Depends(admin)):
    rows = await db.platform_audit.find({}, {"_id": 0}).sort("at", -1).to_list(min(max(limit, 1), 1000))
    names = {c["id"]: c.get("name", "") async for c in db.clinics.find({"id": {"$in": [r.get("target", "") for r in rows]}}, {"_id": 0, "id": 1, "name": 1})}
    return [PlatformAuditEntry(**r, target_name=names.get(r.get("target", ""), "")) for r in rows]


@router.get("/stats", response_model=AdminStats)
async def admin_stats(who: dict = Depends(admin)):
    """Platform summary for the current calendar month (Asia/Baghdad 'today')."""
    today = today_iso()
    month = today[:7]
    t = date.fromisoformat(today)
    plans = {p.id: p for p in await _plans()}
    clinics = await db.clinics.find({}, {"_id": 0}).to_list(10000)
    by_state: dict[str, int] = {}
    stats: dict[str, PlanStat] = {pid: PlanStat(plan_id=pid, plan_name=p.name, price=p.price, days=p.days) for pid, p in plans.items()}
    none = PlanStat(plan_id="", plan_name="بدون باقة")
    expiring, expired_month = [], 0
    for c in clinics:
        st = clinic_state(c)
        by_state[st] = by_state.get(st, 0) + 1
        ps = stats.get(c.get("plan_id", ""), none)
        ps.total += 1
        if st == "active":
            ps.active += 1
            ps.value += ps.price
        exp = c.get("expires_at") or ""
        if exp[:7] == month and st != "deleted":
            if exp < today:
                expired_month += 1
            else:
                owner = await db.members.find_one({"clinic_id": c["id"], "role": "owner"}, {"_id": 0, "email": 1}) or {}
                expiring.append(ExpiringClinic(id=c["id"], name=c.get("name", ""), owner_email=owner.get("email", ""), plan_name=c.get("plan_name", ""),
                                               expires_at=exp, days_left=(date.fromisoformat(exp) - t).days, price=ps.price,
                                               renewal_pending=bool(await db.renewal_requests.find_one({"clinic_id": c["id"], "status": "pending"}))))
    by_plan = [*stats.values(), *([none] if none.total else [])]
    expiring.sort(key=lambda e: e.expires_at)
    return AdminStats(month=month, total=len(clinics), by_state=by_state, by_plan=by_plan,
                      new_this_month=sum(1 for c in clinics if (c.get("created_at") or "")[:7] == month),
                      active_value=sum(p.value for p in by_plan), expiring=expiring, expiring_value=sum(e.price for e in expiring),
                      expired_this_month=expired_month)
