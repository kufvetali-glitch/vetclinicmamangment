"""Owner share links: staff create a revocable token for an animal; anyone with the link sees a read-only summary
(basic data + vaccines + upcoming follow-ups) and can print the clinic's vaccine card. No prices or clinical notes."""

import secrets

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import audit, now_iso, require_perm
from lib.dates import today_iso
from lib.db import db
from lib.platform import require_feature
from models.schemas import PublicAnimal, PublicAnimalInfo, PublicClinic, PublicFamily, PublicFamilyAnimal, PublicVaccine, ShareOut

router = APIRouter()
LIVE = {"deleted": {"$ne": True}}


def _s(v) -> str:
    return "" if v is None else str(v)  # stored values may be numbers or null


def _pub_clinic(c: dict) -> PublicClinic:
    return PublicClinic(name=c.get("name", ""), phone=c.get("phone", ""), logo=c.get("logo", ""), vaccine_card=c.get("vaccine_card"),
                        address=" — ".join(x for x in [c.get("governorate"), c.get("district"), c.get("address")] if x))


def _pub_animal(a: dict) -> PublicAnimalInfo:
    return PublicAnimalInfo(**{k: _s(a.get(k)) for k in PublicAnimalInfo.model_fields})


def _pub_vax(v: dict) -> PublicVaccine:
    return PublicVaccine(**{k: _s(v.get(k)) for k in PublicVaccine.model_fields})


async def _animal(member: dict, animal_id: str) -> dict:
    a = await db.animals.find_one({"id": animal_id, "clinic_id": member["clinic_id"], **LIVE}, {"_id": 0})
    if not a:
        raise HTTPException(status_code=404, detail="الحيوان غير موجود على الخادم بعد — انتظر المزامنة ثم أعد المحاولة")
    return a


@router.post("/animals/{animal_id}/share", response_model=ShareOut)
async def create_share(animal_id: str, member: dict = Depends(require_feature("share", "view"))):
    a = await _animal(member, animal_id)
    s = await db.shares.find_one({"animal_id": a["id"], "clinic_id": member["clinic_id"], "revoked": {"$ne": True}}, {"_id": 0})
    if not s:
        s = {"token": secrets.token_urlsafe(18), "clinic_id": member["clinic_id"], "animal_id": a["id"], "created_at": now_iso(), "revoked": False}
        await db.shares.insert_one(dict(s))
        await audit(member, "share", "animals", a["id"], a.get("code", ""), detail="إنشاء رابط مشاركة للمربي")
    return ShareOut(token=s["token"], created_at=s["created_at"])


@router.delete("/animals/{animal_id}/share", response_model=ShareOut)
async def revoke_share(animal_id: str, member: dict = Depends(require_perm("edit"))):
    a = await _animal(member, animal_id)
    await db.shares.update_many({"animal_id": a["id"], "clinic_id": member["clinic_id"]}, {"$set": {"revoked": True}})
    await audit(member, "unshare", "animals", a["id"], a.get("code", ""), detail="إلغاء روابط المشاركة")
    return ShareOut(token="", created_at=now_iso())


@router.get("/public/animal/{token}", response_model=PublicAnimal)
async def public_animal(token: str):
    s = await db.shares.find_one({"token": token, "revoked": {"$ne": True}}, {"_id": 0})
    a = s and s.get("animal_id") and await db.animals.find_one({"id": s["animal_id"], "clinic_id": s["clinic_id"], **LIVE}, {"_id": 0})
    if not a:
        raise HTTPException(status_code=404, detail="الرابط غير صالح أو أُلغي")
    cid = s["clinic_id"]
    clinic = await db.clinics.find_one({"id": cid}, {"_id": 0}) or {}
    owner = await db.owners.find_one({"id": a.get("owner_id"), "clinic_id": cid}, {"_id": 0}) or {}
    vax = await db.vaccinations.find({"animal_id": a["id"], "clinic_id": cid, **LIVE}, {"_id": 0}).sort("given_date", -1).to_list(200)
    visits = await db.visits.find({"animal_id": a["id"], "clinic_id": cid, "follow_up": {"$gte": today_iso()}, **LIVE}, {"_id": 0, "follow_up": 1}).to_list(50)
    return PublicAnimal(
        clinic=_pub_clinic(clinic), animal=_pub_animal(a),
        owner_name=owner.get("full_name", ""), owner_phone=owner.get("phone", ""),
        vaccines=[_pub_vax(v) for v in vax],
        follow_ups=sorted(v["follow_up"] for v in visits),
    )


@router.post("/owners/{owner_id}/share", response_model=ShareOut)
async def create_family_share(owner_id: str, member: dict = Depends(require_feature("share", "view"))):
    o = await db.owners.find_one({"id": owner_id, "clinic_id": member["clinic_id"], **LIVE}, {"_id": 0})
    if not o:
        raise HTTPException(status_code=404, detail="المربي غير موجود على الخادم بعد — انتظر المزامنة ثم أعد المحاولة")
    s = await db.shares.find_one({"owner_id": o["id"], "clinic_id": member["clinic_id"], "kind": "family", "revoked": {"$ne": True}}, {"_id": 0})
    if not s:
        s = {"token": secrets.token_urlsafe(18), "kind": "family", "clinic_id": member["clinic_id"], "owner_id": o["id"], "created_at": now_iso(), "revoked": False}
        await db.shares.insert_one(dict(s))
        await audit(member, "share", "owners", o["id"], o.get("code", ""), detail="رابط الكارت العائلي للمربي")
    return ShareOut(token=s["token"], created_at=s["created_at"])


@router.get("/public/family/{token}", response_model=PublicFamily)
async def public_family(token: str):
    s = await db.shares.find_one({"token": token, "kind": "family", "revoked": {"$ne": True}}, {"_id": 0})
    o = s and await db.owners.find_one({"id": s["owner_id"], "clinic_id": s["clinic_id"], **LIVE}, {"_id": 0})
    if not o:
        raise HTTPException(status_code=404, detail="الرابط غير صالح أو أُلغي")
    cid = s["clinic_id"]
    clinic = await db.clinics.find_one({"id": cid}, {"_id": 0}) or {}
    animals = await db.animals.find({"owner_id": o["id"], "clinic_id": cid, "status": {"$ne": "archived"}, **LIVE}, {"_id": 0}).sort("name", 1).to_list(50)
    out = []
    for a in animals:
        vax = await db.vaccinations.find({"animal_id": a["id"], "clinic_id": cid, **LIVE}, {"_id": 0}).sort("given_date", -1).to_list(200)
        out.append(PublicFamilyAnimal(animal=_pub_animal(a), vaccines=[_pub_vax(v) for v in vax]))
    return PublicFamily(clinic=_pub_clinic(clinic), owner_name=o.get("full_name", ""), owner_phone=o.get("phone", ""),
                        owner_address=o.get("address", "") or "", animals=out)
