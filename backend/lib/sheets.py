"""Daily medicine-expiry report in the user's Google Sheets (Emergent connector, one connected account).
The first clinic to turn it on claims the connection. Sheet 1 = current status (rewritten), sheet 2 = one summary row per day."""

import os
from datetime import date, datetime
from urllib.parse import quote

from lib.db import db
from lib.gcal import ConnectorError, call_provider

API = "https://sheets.googleapis.com/v4/spreadsheets"
CURRENT, LOG = "الحالة الحالية", "السجل اليومي"
CAT = {"medicine": "أدوية", "vaccine": "لقاحات", "supplies": "مستلزمات بيطرية", "feed": "أعلاف", "other": "منتجات أخرى"}
HEAD = ["الدواء", "التصنيف", "الشركة", "التشغيلة", "الكمية", "الوحدة", "تاريخ الانتهاء", "الأيام المتبقية", "الحالة", "آخر تحديث"]
LOG_HEAD = ["التاريخ", "منتهية", "تنتهي قريباً", "إجمالي الأصناف", "قيمة المنتهية بسعر الشراء (د.ع)", "الأصناف"]


def connection_id() -> str:
    return os.environ.get("GOOGLE_SHEETS_CONNECTION_ID", "").strip()


async def owner_clinic() -> str:
    doc = await db.app_settings.find_one({"key": "sheets_clinic"}, {"_id": 0})
    return (doc or {}).get("value", "")


def _rng(tab: str, cells: str) -> str:
    return quote(f"'{tab}'!{cells}", safe="")


async def _call(method: str, url: str, **kw) -> dict:
    r = await call_provider(connection_id(), method, url, **kw)
    if r.is_error:
        raise ConnectorError("provider_error", f"Google Sheets {r.status_code}: {r.text[:150]}")
    return r.json() if r.content else {}


async def _create(clinic: dict) -> dict:
    body = {"properties": {"title": f"تقرير صلاحية الأدوية — {clinic.get('name', '')}", "locale": "ar"},
            "sheets": [{"properties": {"title": CURRENT, "rightToLeft": True, "gridProperties": {"frozenRowCount": 1}}},
                       {"properties": {"title": LOG, "rightToLeft": True, "gridProperties": {"frozenRowCount": 1}}}]}
    s = await _call("POST", API, json=body)
    sid = s["spreadsheetId"]
    await _call("PUT", f"{API}/{sid}/values/{_rng(LOG, 'A1')}?valueInputOption=RAW", json={"values": [LOG_HEAD]})
    info = {"spreadsheet_id": sid, "url": s.get("spreadsheetUrl", f"https://docs.google.com/spreadsheets/d/{sid}/edit"), "created_at": datetime.utcnow().isoformat() + "Z"}
    await db.clinics.update_one({"id": clinic["id"]}, {"$set": {"sheets": info}})
    return info


async def sync_clinic(clinic: dict, items: list[dict], days: int, today: str) -> dict:
    """Rewrite the current-status sheet and append today's summary row once per day."""
    if not connection_id():
        raise ConnectorError("connection_not_found", "Google Sheets غير مربوط")
    info = clinic.get("sheets") or await _create(clinic)
    sid = info["spreadsheet_id"]
    now = datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")
    rows = [HEAD]
    for p in items:
        left = (date.fromisoformat(p["expiry_date"]) - date.fromisoformat(today)).days
        rows.append([p.get("name", ""), CAT.get(p.get("category"), p.get("category", "")), p.get("manufacturer", "") or "", p.get("batch", "") or "",
                     p.get("quantity", 0), p.get("unit", "") or "", p["expiry_date"], left, "منتهي" if left < 0 else f"ينتهي خلال {days} يوماً", now])
    if len(rows) == 1:
        rows.append(["لا توجد أدوية منتهية أو قريبة من الانتهاء", "", "", "", "", "", "", "", "", now])
    await _call("POST", f"{API}/{sid}/values/{_rng(CURRENT, 'A1:Z5000')}:clear", json={})
    await _call("PUT", f"{API}/{sid}/values/{_rng(CURRENT, 'A1')}?valueInputOption=RAW", json={"values": rows})
    logged = False
    if info.get("last_log_date") != today:
        expired = [p for p in items if p["expiry_date"] < today]
        value = sum(float(p.get("quantity") or 0) * float(p.get("purchase_price") or 0) for p in expired)
        await _call("POST", f"{API}/{sid}/values/{_rng(LOG, 'A1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
                    json={"values": [[today, len(expired), len(items) - len(expired), len(items), round(value), "، ".join(p.get("name", "") for p in items)[:45000]]]})
        logged = True
    out = {"rows": len(items), "logged": logged, "url": info["url"], "last_sync": datetime.utcnow().isoformat() + "Z"}
    await db.clinics.update_one({"id": clinic["id"]}, {"$set": {"sheets.last_sync": out["last_sync"], "sheets.last_rows": len(items),
                                                              **({"sheets.last_log_date": today} if logged else {})}})
    return out
