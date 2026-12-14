"""Subscription notifications: new clinic awaiting approval → admins; 7-day expiry notice → clinic owner (with a renew
button); renewal requests (from the app banner or the email button) → stored for the admin console + emailed to admins."""

import logging
import secrets
import uuid
from datetime import date
from html import escape

from fastapi import APIRouter, Depends, HTTPException, Request

from lib.auth import current_identity, member_name, now_iso
from lib.dates import today_iso
from lib.db import db
from lib.email import EmailError, send_email
from lib.platform import clinic_state, root_admins
from models.schemas import AdminOk

router = APIRouter()
logger = logging.getLogger(__name__)
NOTICE_DAYS = 7


def _box(title: str, body: str, button: tuple[str, str] | None = None) -> str:
    btn = (f'<p style="margin:22px 0"><a href="{escape(button[1])}" style="background:#0f766e;color:#fff;padding:11px 22px;border-radius:8px;'
           f'text-decoration:none;font-weight:bold">{escape(button[0])}</a></p>') if button else ""
    return ('<div dir="rtl" style="direction:rtl;text-align:right;font-family:Tahoma,Arial,sans-serif;background:#f8fafc;padding:24px">'
            '<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px">'
            f'<p style="margin:0 0 12px;color:#0f766e;font-size:18px;font-weight:bold">{escape(title)}</p>{body}{btn}'
            '<p style="margin-top:20px;font-size:12px;color:#94a3b8">رسالة تلقائية من إدارة العيادة البيطرية الذكي</p></div></div>')


async def admin_emails() -> list[str]:
    extra = [a["email"] async for a in db.platform_admins.find({}, {"_id": 0, "email": 1})]
    return sorted(root_admins() | set(extra))


async def notify_admins(subject: str, html: str) -> int:
    sent = 0
    for e in await admin_emails():
        try:
            await send_email(to=e, subject=subject, html=html)
            sent += 1
        except (EmailError, ValueError):
            logger.exception("admin email failed")
    return sent


def base_url(request: Request) -> str:
    return f"https://{request.headers.get('x-forwarded-host') or request.url.netloc}"


async def notify_new_clinic(clinic: dict, owner: dict, base: str) -> None:
    rows = "".join(f'<p style="margin:4px 0"><b>{k}:</b> {escape(str(v))}</p>' for k, v in [
        ("العيادة", clinic.get("name", "")), ("المحافظة", clinic.get("governorate", "")), ("الهاتف", clinic.get("phone", "")),
        ("المالك", member_name(owner)), ("البريد", owner.get("email", ""))] if v)
    await notify_admins(f"طلب تسجيل عيادة جديدة — {clinic.get('name', '')}",
                        _box("عيادة جديدة بانتظار الموافقة", rows, ("فتح لوحة الأدمن", f"{base}/admin")))


async def create_renewal(clinic: dict, by: str, base: str) -> bool:
    """One pending request per clinic; returns False when one is already waiting."""
    if await db.renewal_requests.find_one({"clinic_id": clinic["id"], "status": "pending"}):
        return False
    await db.renewal_requests.insert_one({"id": str(uuid.uuid4()), "clinic_id": clinic["id"], "clinic_name": clinic.get("name", ""),
                                          "requested_by": by, "at": now_iso(), "status": "pending"})
    body = (f'<p>طلبت <b>{escape(clinic.get("name", ""))}</b> تجديد الاشتراك.</p>'
            f'<p>ينتهي الاشتراك الحالي في: <b>{escape(clinic.get("expires_at") or "—")}</b></p><p>مقدم الطلب: {escape(by)}</p>')
    await notify_admins(f"طلب تجديد اشتراك — {clinic.get('name', '')}", _box("طلب تجديد اشتراك", body, ("فتح لوحة الأدمن", f"{base}/admin")))
    return True


async def run_expiry_notices(base: str) -> int:
    """Daily (from the reminders cron): owners of clinics whose subscription ends within 7 days, once per expiry date."""
    today = date.fromisoformat(today_iso())
    sent = 0
    async for c in db.clinics.find({"expires_at": {"$nin": [None, ""]}, "status": {"$in": [None, "active"]}}, {"_id": 0}):
        left = (date.fromisoformat(c["expires_at"]) - today).days
        if not 0 <= left <= NOTICE_DAYS or c.get("expiry_notice_for") == c["expires_at"]:
            continue
        token = c.get("renew_token") or secrets.token_urlsafe(18)
        owners = await db.members.find({"clinic_id": c["id"], "role": "owner", "status": "active"}, {"_id": 0}).to_list(5)
        body = (f'<p>مرحباً {escape(member_name(owners[0]) if owners else "")}،</p>'
                f'<p>ينتهي اشتراك <b>{escape(c.get("name", ""))}</b> في <b>{escape(c["expires_at"])}</b> (بعد {left} يوم).</p>'
                '<p>بعد هذا التاريخ يتوقف الدخول إلى النظام وتبقى بياناتك محفوظة. اضغط الزر لإرسال طلب تجديد لإدارة المنصة.</p>')
        for o in owners:
            try:
                await send_email(to=o["email"], subject=f"اشتراكك ينتهي خلال {left} يوم — {c.get('name', '')}",
                                 html=_box("تذكير بانتهاء الاشتراك", body, ("طلب تجديد الاشتراك", f"{base}/r/{token}")))
                sent += 1
            except (EmailError, ValueError):
                logger.exception("expiry notice failed for %s", c["id"])
        await db.clinics.update_one({"id": c["id"]}, {"$set": {"renew_token": token, "expiry_notice_for": c["expires_at"]}})
    return sent


@router.post("/renewal-request", response_model=AdminOk)
async def request_renewal(request: Request, identity: dict = Depends(current_identity)):
    """From the in-app banner. Works for expired clinics too, so it only needs a membership (not an active clinic)."""
    m = identity["member"]
    if not m or m.get("status") != "active" or m.get("role") not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="طلب التجديد متاح لمالك أو مدير العيادة")
    clinic = await db.clinics.find_one({"id": m["clinic_id"]}, {"_id": 0})
    if clinic_state(clinic) in ("pending", "deleted"):
        raise HTTPException(status_code=409, detail="لا يمكن طلب التجديد لهذا الحساب")
    ok = await create_renewal(clinic, m["email"], base_url(request))
    return AdminOk(detail="تم إرسال طلب التجديد لإدارة المنصة" if ok else "لديك طلب تجديد قيد المراجعة مسبقاً")


@router.post("/public/renew/{token}", response_model=AdminOk)
async def public_renew(token: str, request: Request):
    clinic = await db.clinics.find_one({"renew_token": token}, {"_id": 0})
    if not clinic or clinic_state(clinic) in ("pending", "deleted"):
        raise HTTPException(status_code=404, detail="الرابط غير صالح")
    ok = await create_renewal(clinic, "رابط البريد", base_url(request))
    return AdminOk(detail="تم إرسال طلب التجديد لإدارة المنصة" if ok else "لديك طلب تجديد قيد المراجعة مسبقاً")
