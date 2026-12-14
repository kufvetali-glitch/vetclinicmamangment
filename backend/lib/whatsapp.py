"""Automatic WhatsApp reminders through an approved template — Twilio WhatsApp or Meta WhatsApp Cloud API.
Provider = WHATSAPP_PROVIDER env, else whichever provider's keys are present.
Template variables (in order): {{1}} owner name, {{2}} clinic, {{3}} appointment type, {{4}} animal,
{{5}} date, {{6}} confirmation link."""

import json
import logging
import os
import re

import httpx

logger = logging.getLogger(__name__)
GRAPH_VERSION = "v23.0"


class WhatsAppError(Exception):
    pass


def _env(k: str) -> str:
    return os.environ.get(k, "").strip()


def provider() -> str:
    p = _env("WHATSAPP_PROVIDER").lower()
    twilio = all(_env(k) for k in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_WHATSAPP_FROM", "TWILIO_WHATSAPP_CONTENT_SID"))
    meta = all(_env(k) for k in ("META_WHATSAPP_ACCESS_TOKEN", "META_WHATSAPP_PHONE_NUMBER_ID", "META_WHATSAPP_TEMPLATE_NAME"))
    if p == "twilio":
        return "twilio" if twilio else ""
    if p == "meta":
        return "meta" if meta else ""
    return "meta" if meta else ("twilio" if twilio else "")


def to_e164(phone: str) -> str:
    """Iraqi local numbers (07XXXXXXXXX) → 9647XXXXXXXXX; returns '' when unusable."""
    p = re.sub(r"\D", "", phone or "")
    if p.startswith("00"):
        p = p[2:]
    if p.startswith("0"):
        p = "964" + p[1:]
    return p if 10 <= len(p) <= 15 else ""


async def send_whatsapp(phone: str, params: list[str]) -> str:
    prov = provider()
    to = to_e164(phone)
    if not prov:
        raise WhatsAppError("واتساب غير مُعدّ")
    if not to:
        raise WhatsAppError("رقم الهاتف غير صالح")
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            if prov == "meta":
                r = await client.post(
                    f"https://graph.facebook.com/{GRAPH_VERSION}/{_env('META_WHATSAPP_PHONE_NUMBER_ID')}/messages",
                    headers={"Authorization": f"Bearer {_env('META_WHATSAPP_ACCESS_TOKEN')}"},
                    json={"messaging_product": "whatsapp", "recipient_type": "individual", "to": to, "type": "template",
                          "template": {"name": _env("META_WHATSAPP_TEMPLATE_NAME"),
                                       "language": {"code": _env("META_WHATSAPP_TEMPLATE_LANGUAGE") or "ar"},
                                       "components": [{"type": "body", "parameters": [{"type": "text", "text": v} for v in params]}]}})
                body = r.json() if r.content else {}
                if r.is_error:
                    err = body.get("error", {})
                    raise WhatsAppError(f"Meta {err.get('code', r.status_code)}: {(err.get('error_data') or {}).get('details') or err.get('message', '')}"[:200])
                return (body.get("messages") or [{}])[0].get("id", "")
            sid = _env("TWILIO_ACCOUNT_SID")
            frm = _env("TWILIO_WHATSAPP_FROM")
            r = await client.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json", auth=(sid, _env("TWILIO_AUTH_TOKEN")),
                data={"From": frm if frm.startswith("whatsapp:") else f"whatsapp:{frm}", "To": f"whatsapp:+{to}",
                      "ContentSid": _env("TWILIO_WHATSAPP_CONTENT_SID"),
                      "ContentVariables": json.dumps({str(i + 1): v for i, v in enumerate(params)}, ensure_ascii=False)})
            body = r.json() if r.content else {}
            if r.is_error:
                raise WhatsAppError(f"Twilio {body.get('code', r.status_code)}: {body.get('message', '')}"[:200])
            return body.get("sid", "")
    except httpx.HTTPError as e:
        logger.error("WhatsApp send error: %s", e)
        raise WhatsAppError("تعذر الاتصال بخدمة واتساب")
