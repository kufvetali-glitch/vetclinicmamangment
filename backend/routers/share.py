"""Owner share links: staff create a revocable token for an animal; anyone with the link sees a read-only summary
(basic data + vaccines + upcoming follow-ups) and can print the clinic's vaccine card. No prices or clinical notes.
The same animal link is the QR printed on cards and booklets, which strangers can scan: never return the owner's address there,
and the phone only when the clinic turned it on."""

import secrets

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import audit, now_iso, require_perm
from lib.dates import today_iso
from lib.db import db
from lib.platform import require_feature
from models.schemas import PublicAnimal, PublicAnimalInfo, PublicClinic, PublicFamily, PublicFamilyAnimal, PublicPageDesign, PublicVaccine, ShareOut, SharesIn, SharesOut

router = APIRouter()
LIVE = {"deleted": {"$ne": True}}


def _s(v) -> str:
    return "" if v is None else str(v)  # stored values may be numbers or null


def _pub_clinic(c: dict) -> PublicClinic:
    card = c.get("vaccine_card") and {**c["vaccine_card"], "luxe": None}  # only staff print the bilingual booklet
    return PublicClinic(name=c.get("name", ""), phone=c.get("phone", ""), logo=c.get("logo", ""), vaccine_card=card,
                        address=" — ".join(x for x in [c.get("governorate"), c.get("district"), c.get("address")] if x))


def _pub_animal(a: dict) -> PublicAnimalInfo:
    return PublicAnimalInfo(**{k: _s(a.get(k)) for k in PublicAnimalInfo.model_fields})


def _pub_vax(v: dict) -> PublicVaccine:
    return PublicVaccine(**{k: _s(v.get(k)) for k in PublicVaccine.model_fields})


def _apply_public_design(p: PublicAnimal) -> PublicAnimal:
    """Drop what the clinic hid on the QR page, so it is not in the response either."""
    d = (p.clinic.vaccine_card and p.clinic.vaccine_card.public) or PublicPageDesign()
    hidden = set(d.hidden_fields)
    off = {s.key for s in d.sections if not s.show}
    for k in hidden & {"code", "species", "breed", "sex", "color", "weight", "microchip"}:
        setattr(p.animal, k, "")
    if {"age", "birth_date"} <= hidden:  # the age is worked out from the birth date
        p.animal.birth_date = p.animal.estimated_age = ""
    if "photo" in off:
        p.animal.photo = ""
    if "owner" in hidden:
        p.owner_name = ""
    if not d.show_owner_phone:
        p.owner_phone = ""
    if "upcoming" in off:
        p.follow_ups = []
    if {"vaccines", "upcoming", "print"} <= off:
        p.vaccines = []
    for v in p.vaccines:
        for k in hidden & {"manufacturer", "batch", "vet_name"}:
            setattr(v, k, "")
    return p


async def _animal(member: dict, animal_id: str) -> dict:
    a = await db.animals.find_one({"id": animal_id, "clinic_id": member["clinic_id"], **LIVE}, {"_id": 0})
    if not a:
        raise HTTPException(status_code=404, detail="الحيوان غير موجود على الخادم بعد — انتظر المزامنة ثم أعد المحاولة")
    return a


async def _live_tokens(clinic_id: str, ids: list[str]) -> dict[str, str]:
    rows = await db.shares.find({"clinic_id": clinic_id, "animal_id": {"$in": ids}, "revoked": {"$ne": True}}, {"_id": 0}).to_list(None)
    return {s["animal_id"]: s["token"] for s in rows}


async def _ensure_tokens(member: dict, ids: list[str]) -> dict[str, str]:
    """Token per animal of this clinic, creating the missing ones."""
    cid = member["clinic_id"]
    found = [a["id"] for a in await db.animals.find({"id": {"$in": ids}, "clinic_id": cid, **LIVE}, {"_id": 0, "id": 1}).to_list(None)]
    tokens = await _live_tokens(cid, found)
    new = [{"token": secrets.token_urlsafe(18), "clinic_id": cid, "animal_id": i, "created_at": now_iso(), "revoked": False} for i in found if i not in tokens]
    if new:
        await db.shares.insert_many([dict(s) for s in new])
        await audit(member, "share", "animals", new[0]["animal_id"] if len(new) == 1 else "", detail=f"إنشاء روابط الباركود لعدد {len(new)} حيوان")
        tokens |= {s["animal_id"]: s["token"] for s in new}
    return tokens


@router.post("/animals/shares", response_model=SharesOut)
async def create_shares(body: SharesIn, member: dict = Depends(require_feature("share", "view"))):
    return SharesOut(tokens=await _ensure_tokens(member, list(dict.fromkeys(body.ids))))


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
    return _apply_public_design(PublicAnimal(
        clinic=_pub_clinic(clinic), animal=_pub_animal(a),
        owner_name=_s(owner.get("full_name")), owner_phone=_s(owner.get("phone")),
        vaccines=[_pub_vax(v) for v in vax],
        follow_ups=sorted(v["follow_up"] for v in visits),
    ))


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
    animals = await db.animals.find({"owner_id": o["id"], "clinic_id": member["clinic_id"], **LIVE}, {"_id": 0, "id": 1}).to_list(50)
    await _ensure_tokens(member, [a["id"] for a in animals])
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
    tokens = await _live_tokens(cid, [a["id"] for a in animals])
    out = []
    for a in animals:
        vax = await db.vaccinations.find({"animal_id": a["id"], "clinic_id": cid, **LIVE}, {"_id": 0}).sort("given_date", -1).to_list(200)
        out.append(PublicFamilyAnimal(animal=_pub_animal(a), token=tokens.get(a["id"], ""), vaccines=[_pub_vax(v) for v in vax]))
    return PublicFamily(clinic=_pub_clinic(clinic), owner_name=o.get("full_name", ""), owner_phone=o.get("phone", ""),
                        owner_address=o.get("address", "") or "", animals=out)
