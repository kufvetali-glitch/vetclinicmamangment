"""Platform scope (separate from clinic roles): platform admins, clinic account state (approval / expiry / suspension)
and per-clinic feature flags. Admins are identified by verified email, re-read from the DB on every request."""

import os

from fastapi import Depends, HTTPException

from lib.dates import today_iso
from lib.db import db

# Built-in features (on by default). Custom features created by admins are off by default and given to chosen clinics.
FEATURES: dict[str, str] = {
    "invoices": "الفواتير والمبيعات",
    "finance": "المالية والمصروفات",
    "inventory": "المخزون والأدوية",
    "reports": "التقارير",
    "staff": "الموظفون (حسابات متعددة)",
    "reminders": "التذكير التلقائي",
    "vaccine_card": "تصميم كارت اللقاح",
    "share": "المشاركة مع المربي",
    "integrations": "Google Calendar و Google Sheets",
}
# Collections a disabled feature also blocks at the sync layer (server-side enforcement, not only hidden UI).
COLLECTION_FEATURE = {"invoices": "invoices", "payments": "invoices", "expenses": "finance", "products": "inventory", "stock_moves": "inventory"}


def root_admins() -> set[str]:
    return {e.strip().lower() for e in os.environ.get("PLATFORM_ADMIN_EMAILS", "").split(",") if e.strip()}


async def is_platform_admin(email: str) -> bool:
    email = (email or "").lower()
    return bool(email) and (email in root_admins() or bool(await db.platform_admins.find_one({"email": email})))


async def custom_features() -> list[dict]:
    return await db.platform_features.find({}, {"_id": 0}).sort("created_at", 1).to_list(200)


async def effective_features(clinic: dict, custom: list[dict] | None = None) -> dict[str, bool]:
    custom = await custom_features() if custom is None else custom
    set_ = clinic.get("features") or {}
    out = {k: bool(set_.get(k, True)) for k in FEATURES}
    out.update({f["key"]: bool(set_.get(f["key"], False)) for f in custom})
    return out


def clinic_state(clinic: dict | None) -> str:
    """active | pending | suspended | deleted | expired. Clinics created before approval existed have no status → active."""
    if not clinic:
        return "deleted"
    st = clinic.get("status") or "active"
    if st != "active":
        return st
    if clinic.get("expires_at") and clinic["expires_at"] < today_iso():
        return "expired"
    return "active"


STATE_MSG = {
    "pending": "حساب العيادة بانتظار موافقة إدارة المنصة",
    "suspended": "تم إيقاف حساب العيادة من إدارة المنصة",
    "deleted": "تم حذف حساب العيادة",
    "expired": "انتهت صلاحية اشتراك العيادة",
}


async def require_platform_admin(identity: dict) -> dict:
    if not identity.get("verified") or not await is_platform_admin(identity.get("email", "")):
        raise HTTPException(status_code=403, detail="هذه الصفحة لإدارة المنصة فقط")
    return identity


def require_feature(key: str, perm: str):
    """Clinic permission + the clinic's feature flag, both re-read from the DB."""
    from lib.auth import require_perm

    async def check(member: dict = Depends(require_perm(perm))) -> dict:
        clinic = await db.clinics.find_one({"id": member["clinic_id"]}, {"_id": 0}) or {}
        if not (await effective_features(clinic)).get(key, False):
            raise HTTPException(status_code=403, detail="هذه الميزة غير مفعّلة لحساب عيادتك")
        return member
    return check
