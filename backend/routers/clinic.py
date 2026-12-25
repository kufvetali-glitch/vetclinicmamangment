"""Accounts, clinics, staff & permissions, audit log, backup and demo data."""

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request

from lib.auth import (PERMISSIONS, ROLE_DEFAULTS, audit, current_identity, current_member, is_manager,
                      member_perms, now_iso, require_manager, require_perm)
from lib.db import db
from routers.renewal import base_url, notify_new_clinic
from lib.platform import clinic_state, effective_features, is_platform_admin, require_feature
from models.schemas import (AuditEntry, Clinic, ClinicIn, ClinicLook, VaccineCardDesign, MeOut, Member, OnboardingIn, PrefsIn, ProfileIn,
                            StaffIn, StaffPatch)
from routers.sync import COLLECTIONS, insert_record, next_seq

router = APIRouter()


async def build_me(identity: dict) -> MeOut:
    m = identity["member"]
    admin = bool(identity.get("verified")) and await is_platform_admin(identity["email"])
    if not m:
        return MeOut(user_id=identity["user_id"], email=identity["email"], platform_admin=admin)
    m = await db.members.find_one({"id": m["id"]}, {"_id": 0})
    clinic = await db.clinics.find_one({"id": m["clinic_id"]}, {"_id": 0})
    state = clinic_state(clinic)
    ok = m["status"] == "active" and state == "active"
    return MeOut(user_id=identity["user_id"], email=m["email"], member=Member(**m),
                 clinic=Clinic(**clinic) if clinic else None, platform_admin=admin, account_state=state,
                 features=await effective_features(clinic) if clinic else {},
                 permissions=member_perms(m) if ok else [])


@router.get("/me", response_model=MeOut)
async def me(identity: dict = Depends(current_identity)):
    return await build_me(identity)


@router.post("/onboarding", response_model=MeOut)
async def onboarding(body: OnboardingIn, request: Request, background: BackgroundTasks, identity: dict = Depends(current_identity)):
    if identity["member"]:
        raise HTTPException(status_code=409, detail="الحساب مرتبط بعيادة مسبقاً")
    clinic = {"id": str(uuid.uuid4()), "name": body.clinic_name, "governorate": body.governorate,
              "district": body.district, "address": body.address, "phone": body.phone, "logo": body.logo,
              "owner_user_id": identity["user_id"], "created_at": now_iso(),
              # new clinic owners wait for platform-admin approval (admins themselves are approved immediately)
              "status": "active" if identity.get("verified") and await is_platform_admin(identity["email"]) else "pending"}
    await db.clinics.insert_one(dict(clinic))
    member = {"id": str(uuid.uuid4()), "user_id": identity["user_id"], "clinic_id": clinic["id"],
              "email": identity["email"], "first_name": body.first_name, "second_name": body.second_name,
              "surname": body.surname, "phone": body.phone, "avatar": "", "role": "owner",
              "permissions": PERMISSIONS, "status": "active", "prefs": {}, "created_at": now_iso()}
    await db.members.insert_one(dict(member))
    await audit(member, "create", "clinics", clinic["id"], detail="إنشاء العيادة")
    if clinic["status"] == "pending":  # instant email to every platform admin, sent after the response
        background.add_task(notify_new_clinic, clinic, member, base_url(request))
    identity["member"] = member
    return await build_me(identity)


@router.patch("/me/profile", response_model=MeOut)
async def update_profile(body: ProfileIn, identity: dict = Depends(current_identity), member: dict = Depends(current_member)):
    await db.members.update_one({"id": member["id"]}, {"$set": body.model_dump()})
    return await build_me(identity)


@router.patch("/me/prefs", response_model=MeOut)
async def update_prefs(body: PrefsIn, identity: dict = Depends(current_identity), member: dict = Depends(current_member)):
    await db.members.update_one({"id": member["id"]}, {"$set": {"prefs": body.prefs}})
    return await build_me(identity)


@router.patch("/clinic", response_model=Clinic)
async def update_clinic(body: ClinicIn, member: dict = Depends(require_perm("settings"))):
    await db.clinics.update_one({"id": member["clinic_id"]}, {"$set": body.model_dump()})
    await audit(member, "update", "clinics", member["clinic_id"], detail="تعديل بيانات العيادة")
    return Clinic(**await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0}))


@router.put("/clinic/vaccine-card", response_model=Clinic)
async def save_vaccine_card(body: VaccineCardDesign, member: dict = Depends(require_feature("vaccine_card", "settings"))):
    await db.clinics.update_one({"id": member["clinic_id"]}, {"$set": {"vaccine_card": body.model_dump()}})
    await audit(member, "update", "clinics", member["clinic_id"], detail="تعديل تصميم كارت اللقاح")
    return Clinic(**await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0}))


@router.put("/clinic/look", response_model=Clinic)
async def save_look(body: ClinicLook, member: dict = Depends(require_manager)):
    await db.clinics.update_one({"id": member["clinic_id"]}, {"$set": {"look": body.model_dump()}})
    await audit(member, "update", "clinics", member["clinic_id"], detail="تعديل ألوان التطبيق وقوائمه")
    return Clinic(**await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0}))


@router.get("/staff", response_model=list[Member])
async def list_staff(member: dict = Depends(require_perm("staff"))):
    return await db.members.find({"clinic_id": member["clinic_id"]}, {"_id": 0}).sort("created_at", 1).to_list(500)


def _clean_perms(actor: dict, perms: list[str]) -> list[str]:
    allowed = set(member_perms(actor))
    return [p for p in PERMISSIONS if p in perms and p in allowed]  # nobody grants more than they hold


@router.post("/staff", response_model=Member)
async def invite_staff(body: StaffIn, member: dict = Depends(require_feature("staff", "staff"))):
    if body.role == "admin" and not is_manager(member):
        raise HTTPException(status_code=403, detail="إضافة مدير متاحة لمدير العيادة فقط")
    email = body.email.strip().lower()
    if await db.members.find_one({"email": email, "status": {"$in": ["active", "invited"]}}):
        raise HTTPException(status_code=409, detail="هذا البريد مرتبط بحساب عيادة مسبقاً")
    doc = {"id": str(uuid.uuid4()), "user_id": None, "clinic_id": member["clinic_id"], "email": email,
           "first_name": body.first_name, "second_name": "", "surname": body.surname, "phone": body.phone,
           "avatar": "", "role": body.role,
           "permissions": _clean_perms(member, body.permissions if body.permissions is not None else ROLE_DEFAULTS[body.role]),
           "status": "invited", "prefs": {}, "created_at": now_iso()}
    await db.members.insert_one(dict(doc))
    await audit(member, "create", "members", doc["id"], detail=f"دعوة {email} بدور {body.role}")
    return Member(**doc)


@router.patch("/staff/{member_id}", response_model=Member)
async def update_staff(member_id: str, body: StaffPatch, member: dict = Depends(require_perm("staff"))):
    target = await db.members.find_one({"id": member_id, "clinic_id": member["clinic_id"]}, {"_id": 0})
    if not target:
        raise HTTPException(status_code=404, detail="غير موجود")
    if target["role"] == "owner":
        raise HTTPException(status_code=403, detail="لا يمكن تعديل صلاحيات مالك العيادة")
    # the staff permission alone neither makes managers nor changes one
    if (target["role"] == "admin" or body.role == "admin") and not is_manager(member):
        raise HTTPException(status_code=403, detail="تعديل المديرين متاح لمدير العيادة فقط")
    upd = {}
    if body.role:
        upd["role"] = body.role
    if body.permissions is not None:
        upd["permissions"] = _clean_perms(member, body.permissions)
    if body.status:
        upd["status"] = body.status if target["user_id"] or body.status == "disabled" else "invited"
    await db.members.update_one({"id": member_id}, {"$set": upd})
    await audit(member, "update", "members", member_id, detail=f"تعديل صلاحيات {target['email']}")
    return Member(**await db.members.find_one({"id": member_id}, {"_id": 0}))


@router.get("/audit", response_model=list[AuditEntry])
async def audit_log(limit: int = 300, member: dict = Depends(require_perm("settings"))):
    return await db.audit_logs.find({"clinic_id": member["clinic_id"]}, {"_id": 0}).sort("at", -1).to_list(min(limit, 1000))


@router.get("/backup")
async def backup(member: dict = Depends(require_perm("settings"))):
    cid = member["clinic_id"]
    out = {"clinic": await db.clinics.find_one({"id": cid}, {"_id": 0}), "exported_at": now_iso()}
    for c in COLLECTIONS:
        out[c] = await db[c].find({"clinic_id": cid}, {"_id": 0}).to_list(50000)
    await audit(member, "backup", "clinics", cid, detail="تصدير نسخة احتياطية")
    return out


@router.post("/demo/seed")
async def seed_demo(member: dict = Depends(require_perm("settings"))):
    """Clearly-flagged demo records (is_demo) so the owner can remove them before real use."""
    today = datetime.now(timezone.utc).date()
    d = lambda n: (today + timedelta(days=n)).isoformat()  # noqa: E731
    demo = {"is_demo": True}

    async def add(col, data):
        return await insert_record(member, col, str(uuid.uuid4()), data, "demo", extra=demo)

    o1 = await add("owners", {"full_name": "أحمد كريم الجبوري", "phone": "07701234567", "email": "", "governorate": "بغداد", "district": "الكرخ", "address": "حي المنصور"})
    o2 = await add("owners", {"full_name": "حسين علي الربيعي", "phone": "07809876543", "email": "", "governorate": "بابل", "district": "المحاويل", "address": "قرية النيل"})
    a1 = await add("animals", {"name": "لولو", "species": "cat", "breed": "شيرازي", "sex": "female", "birth_date": d(-800), "color": "أبيض", "weight": 4.2, "status": "active", "owner_id": o1["id"]})
    a2 = await add("animals", {"name": "ريكس", "species": "dog", "breed": "جيرمن شيبرد", "sex": "male", "birth_date": d(-1500), "color": "بني", "weight": 32, "status": "active", "owner_id": o1["id"]})
    a3 = await add("animals", {"name": "بقرة 12", "species": "cow", "breed": "هولشتاين", "sex": "female", "birth_date": d(-1200), "color": "أسود وأبيض", "weight": 520, "status": "active", "owner_id": o2["id"]})
    p1 = await add("products", {"name": "أموكسيسيلين 500", "category": "medicine", "manufacturer": "Pfizer", "batch": "AMX-221", "expiry_date": d(40), "purchase_price": 3000, "sale_price": 5000, "quantity": 40, "min_stock": 10})
    p2 = await add("products", {"name": "لقاح السعار", "category": "vaccine", "manufacturer": "Zoetis", "batch": "RB-77", "expiry_date": d(200), "purchase_price": 8000, "sale_price": 15000, "quantity": 6, "min_stock": 8})
    await add("products", {"name": "علف قطط 2كغ", "category": "feed", "manufacturer": "Royal Canin", "batch": "", "expiry_date": d(300), "purchase_price": 18000, "sale_price": 25000, "quantity": 12, "min_stock": 3})
    await add("visits", {"animal_id": a1["id"], "owner_id": o1["id"], "visit_at": f"{d(-3)}T10:30", "complaint": "فقدان شهية", "exam": "جفاف خفيف", "temperature": 39.4, "weight": 4.1, "diagnosis": "التهاب معدة", "treatment": "محاليل + مضاد حيوي", "follow_up": d(2), "case_status": "active"})
    await add("visits", {"animal_id": a3["id"], "owner_id": o2["id"], "visit_at": f"{d(0)}T09:00", "complaint": "عرج في القائمة الخلفية", "exam": "تورم الحافر", "temperature": 38.9, "weight": 520, "diagnosis": "التهاب الحافر", "treatment": "تنظيف وتضميد", "follow_up": d(7), "case_status": "active"})
    await add("vaccinations", {"animal_id": a2["id"], "owner_id": o1["id"], "vaccine_name": "لقاح السعار", "manufacturer": "Zoetis", "batch": "RB-77", "given_date": d(-365), "dose": "1 مل", "route": "SC", "vet_name": "", "next_due": d(-2)})
    await add("vaccinations", {"animal_id": a1["id"], "owner_id": o1["id"], "vaccine_name": "اللقاح الثلاثي", "manufacturer": "MSD", "batch": "TRI-5", "given_date": d(-25), "dose": "1 مل", "route": "SC", "vet_name": "", "next_due": d(5)})
    inv = await add("invoices", {"owner_id": o1["id"], "animal_id": a1["id"], "date": d(-3), "status": "active", "discount": 0, "payment_method": "cash",
                                 "items": [{"kind": "service", "description": "كشف طبي", "qty": 1, "unit_price": 10000}, {"kind": "product", "product_id": p1["id"], "description": p1["name"], "qty": 2, "unit_price": 5000}]})
    await add("payments", {"invoice_id": inv["id"], "owner_id": o1["id"], "amount": 15000, "date": d(-3), "method": "cash"})
    await add("expenses", {"category": "rent", "description": "إيجار العيادة", "amount": 500000, "date": d(-10)})
    await audit(member, "seed", "clinics", member["clinic_id"], detail="إضافة بيانات تجريبية")
    return {"ok": True, "product_ids": [p1["id"], p2["id"]]}


@router.delete("/demo")
async def delete_demo(member: dict = Depends(require_perm("settings"))):
    cid = member["clinic_id"]
    seq = await next_seq(cid)
    total = 0
    for c in COLLECTIONS:
        r = await db[c].update_many({"clinic_id": cid, "is_demo": True, "deleted": {"$ne": True}},
                                    {"$set": {"deleted": True, "seq": seq, "updated_at": now_iso()}})
        total += r.modified_count
    await audit(member, "delete", "clinics", cid, detail=f"حذف البيانات التجريبية ({total})")
    return {"ok": True, "deleted": total}
