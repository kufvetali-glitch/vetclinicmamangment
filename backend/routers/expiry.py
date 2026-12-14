"""Medicine expiry warnings: per-clinic threshold (days) + a daily email to the clinic owners, sent from the reminders cron."""

import logging
from datetime import date, timedelta
from html import escape

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import audit, now_iso, require_perm
from lib.dates import today_iso
from lib.db import db
from lib.platform import require_feature
from lib.email import EmailError, send_email
from lib import sheets
from lib.gcal import ConnectorError
from models.schemas import Clinic, ExpiryRunOut, ExpirySettings, SheetsStatus, SheetsSyncOut

router = APIRouter()
logger = logging.getLogger(__name__)


def expiry_cfg(clinic: dict) -> dict:
    return {**ExpirySettings().model_dump(), **(clinic.get("expiry") or {})}


async def expiring_products(cid: str, days: int, today: str) -> list[dict]:
    limit = (date.fromisoformat(today) + timedelta(days=days)).isoformat()
    rows = await db.products.find({"clinic_id": cid, "deleted": {"$ne": True}, "is_demo": {"$ne": True},
                                   "expiry_date": {"$nin": [None, ""], "$lte": limit}}, {"_id": 0}).sort("expiry_date", 1).to_list(1000)
    return [p for p in rows if float(p.get("quantity") or 0) > 0]


def _html(clinic: dict, items: list[dict], today: str, days: int) -> str:
    rows = "".join(
        f'<tr><td style="padding:6px;border-bottom:1px solid #e2e8f0">{escape(str(p.get("name", "")))}</td>'
        f'<td style="padding:6px;border-bottom:1px solid #e2e8f0">{escape(str(p.get("batch") or "—"))}</td>'
        f'<td style="padding:6px;border-bottom:1px solid #e2e8f0">{escape(str(p.get("quantity", 0)))} {escape(str(p.get("unit") or ""))}</td>'
        f'<td style="padding:6px;border-bottom:1px solid #e2e8f0;color:{"#be123c" if p["expiry_date"] < today else "#b45309"};font-weight:bold">'
        f'{escape(p["expiry_date"])}{" (منتهي)" if p["expiry_date"] < today else ""}</td></tr>' for p in items)
    return (
        '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Tahoma,Arial,sans-serif;background:#f8fafc;padding:24px">'
        '<div style="max-width:620px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px">'
        f'<p style="margin:0;color:#0f766e;font-size:18px;font-weight:bold">{escape(clinic.get("name", ""))}</p>'
        f'<p style="font-size:15px;color:#0f172a">تنبيه صلاحية الأدوية: {len(items)} صنف منتهٍ أو ينتهي خلال {days} يوماً.</p>'
        '<table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="background:#0f766e;color:#fff">'
        '<th style="padding:6px;text-align:right">الدواء</th><th style="padding:6px;text-align:right">التشغيلة</th>'
        '<th style="padding:6px;text-align:right">الكمية</th><th style="padding:6px;text-align:right">الصلاحية</th></tr></thead>'
        f'<tbody>{rows}</tbody></table>'
        '<p style="margin-top:20px;font-size:12px;color:#94a3b8">رسالة يومية تلقائية من إدارة العيادة البيطرية الذكي — يمكنك تغيير مدة التنبيه أو إيقاف البريد من الإعدادات.</p>'
        '</div></div>'
    )


async def run_expiry(clinic: dict, today: str, force: bool = False) -> dict:
    """One email per clinic per day (force=True for the manual 'send now' button)."""
    cfg = expiry_cfg(clinic)
    out = {"sent": 0, "items": 0, "recipients": []}
    if not cfg["email"] and not force:
        return out
    items = await expiring_products(clinic["id"], cfg["days"], today)
    out["items"] = len(items)
    if not items:
        return out
    if not force:
        r = await db.expiry_log.update_one({"key": f"{clinic['id']}:{today}"}, {"$setOnInsert": {"key": f"{clinic['id']}:{today}", "at": now_iso()}}, upsert=True)
        if not r.upserted_id:
            return out  # already sent today
    owners = await db.members.find({"clinic_id": clinic["id"], "role": {"$in": ["owner", "admin"]}, "status": "active"}, {"_id": 0, "email": 1}).to_list(20)
    for m in owners:
        try:
            await send_email(to=m["email"], subject=f"تنبيه صلاحية الأدوية — {len(items)} صنف — {clinic.get('name', '')}", html=_html(clinic, items, today, cfg["days"]))
            out["sent"] += 1
            out["recipients"].append(m["email"])
        except (EmailError, ValueError):
            logger.exception("expiry email failed for %s", clinic.get("id"))
    return out


@router.put("/clinic/expiry", response_model=Clinic)
async def save_expiry(body: ExpirySettings, member: dict = Depends(require_perm("settings"))):
    await db.clinics.update_one({"id": member["clinic_id"]}, {"$set": {"expiry": body.model_dump()}})
    await audit(member, "settings", "clinics", member["clinic_id"], detail=f"تنبيه الصلاحية: {body.days} يوماً")
    return Clinic(**await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0}))


@router.post("/expiry/send-now", response_model=ExpiryRunOut)
async def send_now(member: dict = Depends(require_feature("inventory", "settings"))):
    clinic = await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0})
    return ExpiryRunOut(**await run_expiry(clinic, today_iso(), force=True))


async def sync_sheets(clinic: dict) -> dict:
    today = today_iso()
    days = expiry_cfg(clinic)["days"]
    return await sheets.sync_clinic(clinic, await expiring_products(clinic["id"], days, today), days, today)


@router.get("/sheets/status", response_model=SheetsStatus)
async def sheets_status(member: dict = Depends(require_perm("view"))):
    owner = await sheets.owner_clinic()
    info = ((await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0, "sheets": 1})) or {}).get("sheets") or {}
    return SheetsStatus(connected=bool(sheets.connection_id()), enabled_here=owner == member["clinic_id"],
                        claimed_elsewhere=bool(owner) and owner != member["clinic_id"], url=info.get("url", ""),
                        last_sync=info.get("last_sync", ""), last_rows=info.get("last_rows", 0))


@router.post("/sheets/sync", response_model=SheetsSyncOut)
async def sheets_sync(member: dict = Depends(require_feature("integrations", "settings"))):
    """Turn on (first clinic claims the connected Google account), create the spreadsheet if needed, and update it now."""
    if not sheets.connection_id():
        raise HTTPException(status_code=409, detail="Google Sheets غير مربوط")
    await db.app_settings.update_one({"key": "sheets_clinic"}, {"$setOnInsert": {"key": "sheets_clinic", "value": member["clinic_id"]}}, upsert=True)
    if await sheets.owner_clinic() != member["clinic_id"]:
        raise HTTPException(status_code=403, detail="حساب Google Sheets المربوط مخصص لعيادة أخرى")
    try:
        out = await sync_sheets(await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0}))
    except ConnectorError as e:
        raise HTTPException(status_code=502, detail=f"تعذر الوصول إلى Google Sheets ({e.code})")
    await audit(member, "settings", "clinics", member["clinic_id"], detail=f"تحديث تقرير الصلاحية في Google Sheets ({out['rows']})")
    return SheetsSyncOut(**out)


async def run_sheets_daily() -> None:
    cid = await sheets.owner_clinic()
    if cid and sheets.connection_id():
        try:
            await sync_sheets(await db.clinics.find_one({"id": cid}, {"_id": 0}))
        except Exception:
            logger.exception("sheets sync failed")
