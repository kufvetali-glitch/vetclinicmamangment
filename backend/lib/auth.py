"""Clinic membership + permission checks. Identity comes from Clerk; the clinic,
role and permissions always come from the app database (never from the request)."""

import os
from datetime import datetime, timezone

import requests
from fastapi import Depends, HTTPException
from starlette.concurrency import run_in_threadpool

try:
    from backend.clerk_auth import require_user
except ModuleNotFoundError:
    from clerk_auth import require_user

from lib.db import db

PERMISSIONS = ["view", "create", "edit", "delete", "invoices", "reports", "staff", "settings"]
ROLES = ["owner", "admin", "vet", "receptionist", "accountant"]
ROLE_DEFAULTS: dict[str, list[str]] = {
    "owner": PERMISSIONS,
    "admin": PERMISSIONS,
    "vet": ["view", "create", "edit", "reports"],
    "receptionist": ["view", "create", "edit", "invoices"],
    "accountant": ["view", "invoices", "reports"],
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clerk_email(user_id: str) -> tuple[str, bool]:
    r = requests.get(
        f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
        headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"},
    )
    r.raise_for_status()
    data = r.json()
    primary = data.get("primary_email_address_id")
    for e in data.get("email_addresses", []):
        if e["id"] == primary or primary is None:
            return e["email_address"].lower(), (e.get("verification") or {}).get("status") == "verified"
    return "", False


async def current_identity(user: dict = Depends(require_user)) -> dict:
    """{user_id, email, member|None}. Joins a pending staff invitation on first sign-in."""
    uid = user["user_id"]
    member = await db.members.find_one({"user_id": uid}, {"_id": 0})
    if member:
        return {"user_id": uid, "email": member["email"], "member": member, "verified": True}
    email, verified = await run_in_threadpool(_clerk_email, uid)
    if email and verified:
        invite = await db.members.find_one({"email": email, "status": "invited", "user_id": None}, {"_id": 0})
        if invite:
            await db.members.update_one({"id": invite["id"]}, {"$set": {"user_id": uid, "status": "active", "joined_at": now_iso()}})
            invite.update(user_id=uid, status="active")
            return {"user_id": uid, "email": email, "member": invite, "verified": True}
    return {"user_id": uid, "email": email, "member": None, "verified": verified}


async def current_member(identity: dict = Depends(current_identity)) -> dict:
    m = identity["member"]
    if not m or m.get("status") != "active":
        raise HTTPException(status_code=403, detail="لا تملك عضوية فعّالة في عيادة")
    from lib.platform import STATE_MSG, clinic_state
    state = clinic_state(await db.clinics.find_one({"id": m["clinic_id"]}, {"_id": 0}))
    if state != "active":  # pending approval / suspended / expired / deleted clinics cannot use the app
        raise HTTPException(status_code=403, detail=STATE_MSG[state])
    return m


def member_perms(member: dict) -> list[str]:
    return PERMISSIONS if member["role"] == "owner" else [p for p in member.get("permissions", []) if p in PERMISSIONS]


def has_perm(member: dict, perm: str) -> bool:
    return perm in member_perms(member)


def require_perm(perm: str):
    async def check(member: dict = Depends(current_member)) -> dict:
        if not has_perm(member, perm):
            raise HTTPException(status_code=403, detail="ليست لديك صلاحية لهذا الإجراء")
        return member
    return check


def is_manager(member: dict) -> bool:
    return member["role"] in ("owner", "admin")


async def require_manager(member: dict = Depends(current_member)) -> dict:
    if not is_manager(member):
        raise HTTPException(status_code=403, detail="هذه الصفحة لمدير العيادة فقط")
    return member


def member_name(m: dict) -> str:
    return " ".join(x for x in [m.get("first_name"), m.get("surname")] if x) or m.get("email", "")


async def audit(member: dict, action: str, collection: str, record_id: str = "", code: str = "", device_id: str = "", detail: str = ""):
    import uuid
    await db.audit_logs.insert_one({
        "id": str(uuid.uuid4()), "clinic_id": member["clinic_id"], "at": now_iso(),
        "user_id": member.get("user_id"), "user_name": member_name(member), "action": action,
        "collection": collection, "record_id": record_id, "code": code, "device_id": device_id, "detail": detail,
    })
