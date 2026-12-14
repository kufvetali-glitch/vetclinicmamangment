"""Google Calendar sync through the user's Emergent connector (one connected account). Only the clinic that
turned sync on first may use it. Event ids are derived from record ids, so re-syncing updates, never duplicates."""

import os
import time
from datetime import date, datetime, timedelta

import httpx

from lib.dates import today_iso
from lib.db import db

CONNECTORS_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
API = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
_tokens: dict[str, tuple[str, float]] = {}


class ConnectorError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def _expiry(expires_at: str | None) -> float:
    try:
        return datetime.fromisoformat(expires_at.replace("Z", "+00:00")).timestamp()
    except (AttributeError, ValueError):
        return time.time() + 300


async def provider_token(connection_id: str, fresh: bool = False) -> str:
    token, expires = _tokens.get(connection_id, ("", 0.0))
    if token and not fresh and time.time() < expires - 60:
        return token
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.post(CONNECTORS_BASE.rstrip("/") + "/connectors/v2/access-token",
                              headers={"Authorization": f"Bearer {os.environ['EMERGENT_LLM_KEY']}"}, json={"connection_id": connection_id})
    body = r.json()
    if r.status_code != 200:
        raise ConnectorError(body.get("code", "provider_error"), body.get("message", r.text))
    _tokens[connection_id] = (body["access_token"], _expiry(body.get("expires_at")))
    return body["access_token"]


async def call_provider(connection_id: str, method: str, url: str, **kwargs) -> httpx.Response:
    for fresh in (False, True):
        token = await provider_token(connection_id, fresh=fresh)
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.request(method, url, headers={"Authorization": f"Bearer {token}"}, **kwargs)
        if r.status_code != 401:
            return r
    return r


def connection_id() -> str:
    return os.environ.get("GOOGLE_CALENDAR_CONNECTION_ID", "").strip()


async def owner_clinic() -> str:
    doc = await db.app_settings.find_one({"key": "gcal_clinic"}, {"_id": 0})
    return (doc or {}).get("value", "")


async def _upsert(cid: str, event_id: str, body: dict) -> None:
    r = await call_provider(cid, "POST", API, json={"id": event_id, **body})
    if r.status_code == 409:  # already there → update it
        r = await call_provider(cid, "PUT", f"{API}/{event_id}", json=body)
    if r.is_error:
        raise ConnectorError("provider_error", f"Google {r.status_code}: {r.text[:150]}")


async def sync_clinic(clinic: dict) -> dict:
    """Push every upcoming vaccine due date (latest dose) and follow-up visit of the clinic to the calendar."""
    conn = connection_id()
    out = {"synced": 0, "failed": 0}
    if not conn:
        raise ConnectorError("connection_not_found", "Google Calendar غير مربوط")
    cid, today = clinic["id"], today_iso()
    live = {"clinic_id": cid, "deleted": {"$ne": True}, "is_demo": {"$ne": True}}
    items: list[tuple[str, dict, str, str]] = []
    latest: dict[tuple, dict] = {}
    for v in await db.vaccinations.find({**live, "next_due": {"$gte": today}}, {"_id": 0}).to_list(5000):
        k = (v.get("animal_id"), v.get("vaccine_name"))
        if k not in latest or (v.get("given_date") or "") > (latest[k].get("given_date") or ""):
            latest[k] = v
    for v in latest.values():
        items.append(("v", v, v["next_due"], f"لقاح {v.get('vaccine_name', '')}"))
    for v in await db.visits.find({**live, "follow_up": {"$gte": today}}, {"_id": 0}).to_list(5000):
        items.append(("f", v, v["follow_up"], "مراجعة"))
    for kind, rec, day, what in items:
        animal = await db.animals.find_one({"id": rec.get("animal_id"), "clinic_id": cid}, {"_id": 0}) or {}
        owner = await db.owners.find_one({"id": animal.get("owner_id"), "clinic_id": cid}, {"_id": 0}) or {}
        event_id = "vetpro" + kind + rec["id"].replace("-", "").lower()
        if not all(c in "0123456789abcdefghijklmnopqrstuv" for c in event_id):
            event_id = "vetpro" + kind + rec["id"].encode().hex()
        body = {"summary": f"{what} — {animal.get('name', '')} ({animal.get('code', '')})",
                "description": f"المربي: {owner.get('full_name', '')} {owner.get('phone', '')}\nالعيادة: {clinic.get('name', '')}\nأُضيف تلقائياً من إدارة العيادة البيطرية الذكي",
                "start": {"date": day}, "end": {"date": (date.fromisoformat(day) + timedelta(days=1)).isoformat()},
                "reminders": {"useDefault": True}}
        try:
            await _upsert(conn, event_id, body)
            out["synced"] += 1
        except ConnectorError:
            out["failed"] += 1
    await db.clinics.update_one({"id": cid}, {"$set": {"gcal_last_sync": datetime.utcnow().isoformat() + "Z", "gcal_last_result": out}})
    return out
