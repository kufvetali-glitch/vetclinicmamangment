"""Automatic reminders (email + WhatsApp) to animal owners before vaccine due dates and follow-ups, with a
public confirmation link. A platform cron (.emergent/crons.yml) calls /api/cron/reminders daily; every
reminder is logged once per channel (unique key) so retries and duplicate cron deliveries never resend."""

import hmac
import logging
import os
import secrets
import uuid
from datetime import date, timedelta
from html import escape

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pymongo.errors import DuplicateKeyError

from lib.auth import audit, now_iso, require_perm
from lib.dates import today_iso
from lib.db import db
from lib.email import EmailError, send_email
from lib.whatsapp import WhatsAppError, provider, send_whatsapp
from lib import gcal
from lib.platform import clinic_state, effective_features, require_feature
from routers.expiry import run_expiry, run_sheets_daily
from routers.renewal import run_expiry_notices
from models.schemas import CalendarStatus, CalendarSyncOut, ConfirmIn, ConfirmInfo, ReminderLog, RemindersIn, ReminderRunOut

router = APIRouter()
logger = logging.getLogger(__name__)

ALLOWED_DAYS = (7, 3, 1)
DEFAULT_REMINDERS = {"enabled": True, "days": [7, 3, 1], "email": True, "whatsapp": False}
LIVE = {"deleted": {"$ne": True}, "is_demo": {"$ne": True}}


def clinic_reminders(clinic: dict) -> dict:
    return {**DEFAULT_REMINDERS, **(clinic.get("reminders") or {})}


def public_base(request: Request) -> str:
    host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip()
    return f"https://{host}" if host and not host.startswith(("localhost", "127.")) else ""


def _when(d: int) -> str:
    return {1: "غداً", 3: "بعد 3 أيام", 7: "بعد أسبوع"}.get(d, f"بعد {d} أيام")


def _email_html(clinic: dict, owner: dict, animal: dict, what: str, target: str, d: int, link: str) -> str:
    c = {k: escape(str(clinic.get(k) or "")) for k in ("name", "phone", "address", "governorate")}
    place = " — ".join(x for x in (c["governorate"], c["address"]) if x)
    button = (f'<p style="margin:20px 0"><a href="{escape(link)}" style="background:#0f766e;color:#ffffff;padding:10px 18px;'
              'border-radius:8px;text-decoration:none;font-weight:bold">تأكيد الحضور أو تغيير الموعد</a></p>') if link else ""
    return (
        '<table role="presentation" width="100%" dir="rtl" style="direction:rtl;text-align:right;'
        'font-family:Tahoma,Arial,sans-serif;background:#f8fafc;padding:24px"><tr><td>'
        '<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;'
        'border:1px solid #e2e8f0;border-radius:12px"><tr><td style="padding:24px">'
        f'<p style="margin:0 0 4px;color:#0f766e;font-size:18px;font-weight:bold">{c["name"]}</p>'
        f'<p style="margin:0 0 16px;color:#64748b;font-size:13px">{place}</p>'
        f'<p style="font-size:15px;color:#0f172a">مرحباً {escape(owner.get("full_name") or "")}،</p>'
        f'<p style="font-size:15px;color:#0f172a;line-height:1.8">نذكّركم بموعد <b>{escape(what)}</b> '
        f'للحيوان <b>{escape(animal.get("name") or "")}</b> ({escape(animal.get("code") or "")}) '
        f'{_when(d)}، بتاريخ <b>{escape(target)}</b>.</p>' + button
        + (f'<p style="font-size:14px;color:#334155">للاستفسار: <a href="tel:{c["phone"]}" style="color:#0f766e">{c["phone"]}</a></p>' if c["phone"] else "")
        + f'<p style="margin-top:24px;font-size:12px;color:#94a3b8">رسالة تذكير تلقائية من {c["name"]} عبر إدارة العيادة البيطرية الذكي. '
        'لا نطلب منكم أي كلمة مرور أو بيانات دفع عبر البريد.</p>'
        '</td></tr></table></td></tr></table>'
    )


async def _due_items(cid: str, target: str) -> list[tuple[str, dict, str]]:
    items: list[tuple[str, dict, str]] = []
    for v in await db.vaccinations.find({"clinic_id": cid, "next_due": target, **LIVE}, {"_id": 0}).to_list(5000):
        newer = await db.vaccinations.find_one({"clinic_id": cid, "animal_id": v.get("animal_id"), "vaccine_name": v.get("vaccine_name"),
                                                "given_date": {"$gt": v.get("given_date") or ""}, "deleted": {"$ne": True}}, {"_id": 1})
        if not newer:  # only the latest dose schedules the next one
            items.append(("vaccine", v, f"لقاح {v.get('vaccine_name') or ''}"))
    for v in await db.visits.find({"clinic_id": cid, "follow_up": target, **LIVE}, {"_id": 0}).to_list(5000):
        items.append(("follow_up", v, "المراجعة"))
    return items


async def _confirmation(cid: str, kind: str, rec: dict, animal: dict, owner: dict, what: str, target: str) -> str:
    key = f"{kind}:{rec['id']}:{target}"
    doc = {"token": secrets.token_urlsafe(24), "key": key, "clinic_id": cid, "kind": kind, "record_id": rec["id"],
           "animal_id": animal["id"], "owner_id": owner["id"], "what": what, "target_date": target,
           "status": "none", "note": "", "created_at": now_iso()}
    await db.confirmations.update_one({"key": key}, {"$setOnInsert": doc}, upsert=True)
    return (await db.confirmations.find_one({"key": key}, {"token": 1}))["token"]


async def _log_once(log: dict) -> bool:
    try:
        await db.reminder_log.insert_one(dict(log))
        return True
    except DuplicateKeyError:
        return False


async def run_clinic(clinic: dict, today: str, base: str) -> dict:
    cfg = clinic_reminders(clinic)
    out = {"sent": 0, "failed": 0, "skipped": 0}
    if not cfg["enabled"]:
        return out
    cid = clinic["id"]
    wa_on = cfg["whatsapp"] and bool(provider())
    for d in sorted({int(x) for x in cfg["days"] if int(x) in ALLOWED_DAYS}):
        target = (date.fromisoformat(today) + timedelta(days=d)).isoformat()
        for kind, rec, what in await _due_items(cid, target):
            animal = await db.animals.find_one({"id": rec.get("animal_id"), "clinic_id": cid, "deleted": {"$ne": True}}, {"_id": 0})
            if not animal or animal.get("status", "active") != "active":
                continue
            owner = await db.owners.find_one({"id": animal.get("owner_id"), "clinic_id": cid, "deleted": {"$ne": True}}, {"_id": 0})
            if not owner:
                continue
            email = (owner.get("email") or "").strip()
            channels = [c for c, ok in (("email", cfg["email"] and "@" in email), ("whatsapp", wa_on and bool(owner.get("phone")))) if ok]
            if not channels:
                out["skipped"] += 1
                continue
            token = await _confirmation(cid, kind, rec, animal, owner, what, target)
            link = f"{base}/c/{token}" if base else ""
            for ch in channels:
                log = {"id": str(uuid.uuid4()), "key": f"{'wa:' if ch == 'whatsapp' else ''}{kind}:{rec['id']}:{target}:{d}",
                       "channel": ch, "clinic_id": cid, "kind": kind, "record_id": rec["id"], "animal_id": animal["id"],
                       "animal_name": animal.get("name", ""), "owner_name": owner.get("full_name", ""),
                       "email": email if ch == "email" else owner.get("phone", ""), "target_date": target, "days_before": d,
                       "status": "pending", "error": "", "sent_at": now_iso(), "confirm_key": f"{kind}:{rec['id']}:{target}"}
                if not await _log_once(log):
                    continue  # already sent (or attempted) on this channel for this appointment and offset
                try:
                    if ch == "email":
                        subject = f"تذكير بموعد {what} لـ {animal.get('name', '')} — {clinic.get('name', '')}"
                        await send_email(to=email, subject=subject, html=_email_html(clinic, owner, animal, what, target, d, link))
                    else:
                        await send_whatsapp(owner["phone"], [owner.get("full_name", ""), clinic.get("name", ""), what,
                                                             animal.get("name", ""), target, link or "-"])
                    await db.reminder_log.update_one({"id": log["id"]}, {"$set": {"status": "sent"}})
                    out["sent"] += 1
                except (EmailError, WhatsAppError, ValueError) as e:
                    await db.reminder_log.update_one({"id": log["id"]}, {"$set": {"status": "failed", "error": str(e)[:200]}})
                    out["failed"] += 1
    return out


async def run_all(run_id: str, base: str) -> None:
    today = today_iso()
    total = {"sent": 0, "failed": 0, "skipped": 0}
    async for clinic in db.clinics.find({}, {"_id": 0}):
        if clinic_state(clinic) != "active":  # pending / suspended / expired / deleted clinics get no automatic messages
            continue
        feats = await effective_features(clinic)
        try:
            if not feats.get("reminders"):
                raise StopIteration
            r = await run_clinic(clinic, today, base)
            for k in total:
                total[k] += r[k]
        except StopIteration:
            pass
        except Exception:  # one clinic's failure must not stop the others
            logger.exception("reminders failed for clinic %s", clinic.get("id"))
        try:
            if feats.get("inventory"):
                await run_expiry(clinic, today)
        except Exception:
            logger.exception("expiry email failed for clinic %s", clinic.get("id"))
    await run_sheets_daily()
    try:
        await run_expiry_notices(base)
    except Exception:
        logger.exception("subscription notices failed")
    gcal_cid = await gcal.owner_clinic()
    if gcal_cid and gcal.connection_id():
        try:
            await gcal.sync_clinic(await db.clinics.find_one({"id": gcal_cid}, {"_id": 0}))
        except Exception:
            logger.exception("calendar sync failed")
    await db.cron_runs.update_one({"run_id": run_id}, {"$set": {"done_at": now_iso(), **total}})


@router.post("/cron/reminders", status_code=202)
async def cron_reminders(request: Request, background: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    secret = os.environ.get("WEBHOOK_CRON_SECRET", "")
    auth = request.headers.get("authorization", "")
    token = auth[7:] if auth.lower().startswith("bearer ") else ""
    if not secret or not token or not hmac.compare_digest(token, secret):
        raise HTTPException(status_code=401, detail="Unauthorized")
    try:
        body = await request.json()
    except Exception:
        body = None
    if body is not None and not isinstance(body, dict):
        raise HTTPException(status_code=400, detail="Invalid body")
    run_id = request.headers.get("x-webhook-id") or (body or {}).get("run_id") or str(uuid.uuid4())
    try:
        await db.cron_runs.insert_one({"run_id": run_id, "job": "reminders", "received_at": now_iso()})
    except DuplicateKeyError:
        return {"accepted": True, "duplicate": True}
    background.add_task(run_all, run_id, public_base(request))
    return {"accepted": True}


@router.get("/reminders/settings", response_model=RemindersIn)
async def get_settings(member: dict = Depends(require_perm("view"))):
    clinic = await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0}) or {}
    return RemindersIn(**clinic_reminders(clinic), whatsapp_ready=bool(provider()))


@router.put("/reminders/settings", response_model=RemindersIn)
async def put_settings(body: RemindersIn, member: dict = Depends(require_feature("reminders", "settings"))):
    days = sorted({d for d in body.days if d in ALLOWED_DAYS}, reverse=True)
    cfg = {"enabled": body.enabled, "days": days, "email": body.email, "whatsapp": body.whatsapp}
    await db.clinics.update_one({"id": member["clinic_id"]}, {"$set": {"reminders": cfg}})
    await audit(member, "settings", "clinics", member["clinic_id"], detail="إعدادات التذكير التلقائي")
    return RemindersIn(**cfg, whatsapp_ready=bool(provider()))


@router.get("/reminders/log", response_model=list[ReminderLog])
async def reminder_log(member: dict = Depends(require_perm("view"))):
    rows = await db.reminder_log.find({"clinic_id": member["clinic_id"]}, {"_id": 0}).sort("sent_at", -1).to_list(200)
    keys = list({r.get("confirm_key") or ":".join(r["key"].removeprefix("wa:").split(":")[:3]) for r in rows})
    conf = {c["key"]: c async for c in db.confirmations.find({"clinic_id": member["clinic_id"], "key": {"$in": keys}}, {"_id": 0})}
    for r in rows:
        c = conf.get(r.get("confirm_key") or ":".join(r["key"].removeprefix("wa:").split(":")[:3])) or {}
        r["response"], r["response_note"] = c.get("status", "none"), c.get("note", "")
    return rows


@router.post("/reminders/run", response_model=ReminderRunOut)
async def run_now(request: Request, member: dict = Depends(require_feature("reminders", "settings"))):
    """Run today's reminders for the caller's clinic now (same dedupe as the daily cron)."""
    clinic = await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0})
    if not clinic:
        raise HTTPException(status_code=404, detail="العيادة غير موجودة")
    return ReminderRunOut(**await run_clinic(clinic, today_iso(), public_base(request)))


async def _conf_info(token: str) -> tuple[dict, ConfirmInfo]:
    c = await db.confirmations.find_one({"token": token}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="الرابط غير صالح")
    clinic = await db.clinics.find_one({"id": c["clinic_id"]}, {"_id": 0}) or {}
    animal = await db.animals.find_one({"id": c["animal_id"]}, {"_id": 0}) or {}
    return c, ConfirmInfo(clinic_name=clinic.get("name", ""), clinic_phone=clinic.get("phone", ""), animal_name=animal.get("name", ""),
                          what=c["what"], target_date=c["target_date"], status=c["status"], note=c.get("note", ""))


@router.get("/public/confirm/{token}", response_model=ConfirmInfo)
async def get_confirmation(token: str):
    return (await _conf_info(token))[1]


@router.post("/public/confirm/{token}", response_model=ConfirmInfo)
async def answer_confirmation(token: str, body: ConfirmIn):
    c, _ = await _conf_info(token)
    if c["target_date"] < today_iso():
        raise HTTPException(status_code=410, detail="انتهى موعد هذا التذكير")
    await db.confirmations.update_one({"token": token}, {"$set": {"status": body.action, "note": body.note.strip(), "responded_at": now_iso()}})
    return (await _conf_info(token))[1]


async def _cal_status(member: dict) -> CalendarStatus:
    owner = await gcal.owner_clinic()
    clinic = await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0}) or {}
    res = clinic.get("gcal_last_result") or {}
    return CalendarStatus(connected=bool(gcal.connection_id()), enabled_here=owner == member["clinic_id"],
                          claimed_elsewhere=bool(owner) and owner != member["clinic_id"], last_sync=clinic.get("gcal_last_sync", ""),
                          synced=res.get("synced", 0), failed=res.get("failed", 0))


@router.get("/calendar/status", response_model=CalendarStatus)
async def calendar_status(member: dict = Depends(require_perm("view"))):
    return await _cal_status(member)


@router.post("/calendar/sync", response_model=CalendarSyncOut)
async def calendar_sync(member: dict = Depends(require_feature("integrations", "settings"))):
    """Turn on (first clinic claims the connected calendar) and push upcoming appointments now; the daily cron keeps it updated."""
    if not gcal.connection_id():
        raise HTTPException(status_code=409, detail="تقويم Google غير مربوط")
    await db.app_settings.update_one({"key": "gcal_clinic"}, {"$setOnInsert": {"key": "gcal_clinic", "value": member["clinic_id"]}}, upsert=True)
    if await gcal.owner_clinic() != member["clinic_id"]:
        raise HTTPException(status_code=403, detail="التقويم المربوط مخصص لعيادة أخرى")
    try:
        out = await gcal.sync_clinic(await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0}))
    except gcal.ConnectorError as e:
        raise HTTPException(status_code=502, detail=f"تعذر الوصول إلى تقويم Google ({e.code})")
    await audit(member, "settings", "clinics", member["clinic_id"], detail=f"مزامنة تقويم Google ({out['synced']})")
    return CalendarSyncOut(**out)
