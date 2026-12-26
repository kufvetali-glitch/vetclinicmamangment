"""Public QR page: anyone may open it, so it must not carry the owner's contact details, and staff may only
create links for their own clinic. In-process on an in-memory Mongo, like test_clinic_look.py."""

import asyncio
import os

import httpx
import pytest

mongomock_motor = pytest.importorskip("mongomock_motor")
os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
os.environ.setdefault("DB_NAME", "test")

from fastapi import FastAPI, Header  # noqa: E402

from lib import auth, platform  # noqa: E402
from routers import clinic, share  # noqa: E402


@pytest.fixture
def call(monkeypatch):
    db = mongomock_motor.AsyncMongoMockClient()["test"]
    for mod in (auth, platform, clinic, share):
        monkeypatch.setattr(mod, "db", db)

    async def seed():
        await db.clinics.insert_many([{"id": c, "name": c, "status": "active", "phone": "0780"} for c in ("c1", "c2")])
        await db.members.insert_one({"id": "vet", "user_id": "u-vet", "clinic_id": "c1", "email": "vet@example.com", "role": "owner",
                                     "permissions": auth.ROLE_DEFAULTS["owner"], "status": "active", "created_at": "1"})
        await db.owners.insert_one({"id": "o1", "clinic_id": "c1", "full_name": "أحمد", "phone": "07701234567", "address": "شارع 14"})
        await db.animals.insert_many([{"id": "a1", "clinic_id": "c1", "owner_id": "o1", "name": "بوبي", "weight": 28, "photo": "data:image/png;base64,AA", "notes": "سري"},
                                      {"id": "a2", "clinic_id": "c1", "owner_id": "o1", "name": "لولو"}, {"id": "x1", "clinic_id": "c2", "name": "غريب"}])
        await db.vaccinations.insert_one({"id": "v1", "clinic_id": "c1", "animal_id": "a1", "vaccine_name": "داء الكلب", "given_date": "2026-01-01", "next_due": "2027-01-01"})
    asyncio.run(seed())

    app = FastAPI()
    app.include_router(clinic.router, prefix="/api")
    app.include_router(share.router, prefix="/api")

    async def fake_user(x_user: str = Header()):
        return {"user_id": f"u-{x_user}"}
    app.dependency_overrides[auth.require_user] = fake_user

    def request(user, method, path, body=None):
        async def go():
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t/api") as c:
                return await c.request(method, path, json=body, headers={"x-user": user} if user else {})
        return asyncio.run(go())
    return request


def _tokens(call, *ids):
    return call("vet", "POST", "/animals/shares", {"ids": list(ids)}).json()["tokens"]


def test_tokens_are_reused_and_limited_to_the_clinic(call):
    first = _tokens(call, "a1", "a2", "x1", "nope")
    assert set(first) == {"a1", "a2"} and first["a1"] != first["a2"]
    assert _tokens(call, "a1", "a1") == {"a1": first["a1"]}
    assert call("vet", "POST", "/animals/a1/share").json()["token"] == first["a1"]


def test_public_page_shows_animal_without_owner_contact(call):
    r = call(None, "GET", f"/public/animal/{_tokens(call, 'a1')['a1']}")
    assert r.status_code == 200
    body = r.json()
    assert (body["animal"]["name"], body["animal"]["photo"]) == ("بوبي", "data:image/png;base64,AA")
    assert body["vaccines"][0]["next_due"] == "2027-01-01"
    for private in ("07701234567", "شارع 14", "سري"):
        assert private not in r.text


def test_guessed_or_revoked_link_is_refused(call):
    token = _tokens(call, "a1")["a1"]
    assert call(None, "GET", "/public/animal/a1").status_code == 404
    call("vet", "DELETE", "/animals/a1/share")
    assert call(None, "GET", f"/public/animal/{token}").status_code == 404
    assert _tokens(call, "a1")["a1"] != token


def test_family_page_gives_each_animal_its_own_link(call):
    fam = call("vet", "POST", "/owners/o1/share").json()["token"]
    got = {x["animal"]["id"]: x["token"] for x in call(None, "GET", f"/public/family/{fam}").json()["animals"]}
    assert got == _tokens(call, "a1", "a2")


def test_card_colours(call):
    assert _save(call, colors={"head_bg": "#112233", "line": ""}, themes={"id": {"colors": {"name": "#445566"}}}) == 200
    card = call("vet", "GET", "/me").json()["clinic"]["vaccine_card"]
    assert card["colors"]["head_bg"] == "#112233" and card["themes"]["id"]["colors"]["name"] == "#445566"
    assert _save(call, colors={"head_bg": "red;"}) == 422
    assert _save(call, colors={"other": "#112233"}) == 422


def test_luxe_booklet_is_saved_but_not_public(call):
    luxe = {"page_w": 120, "logo": "data:image/png;base64,AA", "clinic": {"facebook": "vet.page"}, "tables": [{"id": "t1", "title": "كشوفات", "source": "visits", "cols": [{"key": "diagnosis", "label": "التشخيص", "w": 40}]}],
            "pages": {"clinic": {"els": [{"id": "a", "kind": "list", "x": 5, "y": 5, "w": 90, "h": 40, "rows": [{"label": "العنوان", "value": "{address}"}]}]}}}
    assert _save(call, luxe=luxe) == 200
    got = call("vet", "GET", "/me").json()["clinic"]["vaccine_card"]["luxe"]
    assert (got["page_w"], got["tables"][0]["cols"][0]["key"], got["pages"]["clinic"]["els"][0]["rows"][0]["value"]) == (120, "diagnosis", "{address}")
    assert "vet.page" not in call(None, "GET", f"/public/animal/{_tokens(call, 'a1')['a1']}").text
    assert _save(call, luxe={"page_w": 5}) == 422
    assert _save(call, luxe={"order": ["cover_en", "t:t1", "cover"]}) == 200
    assert _save(call, luxe={"order": ["x" * 40]}) == 422
    pic = {"id": "pet", "kind": "emblem", "x": 0, "y": 0, "w": 50, "h": 50}
    assert _save(call, luxe={"pages": {"cover": {"els": [{**pic, "fit": "cover", "zoom": 2, "radius": 50, "bw": 1, "bc": "accent"}]}}, "tables": [{"id": "t", "margin": [5, 6, 7, 8]}]}) == 200
    assert _save(call, luxe={"pages": {"cover": {"els": [{**pic, "bc": "red;"}]}}}) == 422
    assert _save(call, luxe={"tables": [{"id": "t", "margin": [-5, 6, 7, 8]}]}) == 422


def test_booklet_table_colours(call):
    t = {"id": "t", "colors": {"head_bg": "#112233", "line": ""}, "cols": [{"label": "التاريخ", "bg": "#fff4d6"}]}
    assert _save(call, luxe={"tables": [t]}) == 200
    got = call("vet", "GET", "/me").json()["clinic"]["vaccine_card"]["luxe"]["tables"][0]
    assert (got["colors"]["head_bg"], got["cols"][0]["bg"]) == ("#112233", "#fff4d6")
    assert _save(call, luxe={"tables": [{**t, "colors": {"head_bg": "red;"}}]}) == 422


def test_own_design_on_booklet_pages(call):
    def pic(n):
        return {"id": "design", "kind": "image", "x": 0, "y": 0, "w": 100, "h": 100, "opacity": 0.4, "rot": 270, "image": "data:image/png;base64," + "A" * n}
    assert _save(call, luxe={"tables": [{"id": "t", "bare": True, "art": pic(40)}]}) == 200
    assert call("vet", "GET", "/me").json()["clinic"]["vaccine_card"]["luxe"]["tables"][0]["art"]["rot"] == 270
    assert _save(call, luxe={"tables": [{"id": "t", "art": {**pic(4), "image": "https://example.com/a.png"}}]}) == 422
    assert _save(call, luxe={"tables": [{"id": f"t{i}", "art": pic(600_000)} for i in range(6)]}) == 422  # all pictures share one limit
    assert _save(call, luxe={"logo": "https://example.com/a.png"}) == 422


def test_design_saved_with_the_old_booklet_still_opens(call):
    assert _save(call, booklet={"rows": 5}, themes={"book": {"primary": "#112233"}}, title="كارت") == 200
    assert call("vet", "GET", "/me").json()["clinic"]["vaccine_card"]["title"] == "كارت"


def _save(call, **design):
    return call("vet", "PUT", "/clinic/vaccine-card", design).status_code


def test_hidden_on_qr_page_is_not_sent(call):
    token = _tokens(call, "a1")["a1"]
    page = {"hidden_fields": ["weight", "owner"], "sections": [{"key": "photo", "show": False}, {"key": "info"}]}
    assert _save(call, public=page) == 200
    body = call(None, "GET", f"/public/animal/{token}").json()
    assert (body["animal"]["weight"], body["animal"]["photo"], body["owner_name"], body["owner_phone"]) == ("", "", "", "")
    assert body["animal"]["name"] == "بوبي" and body["vaccines"]


def test_owner_phone_only_when_the_clinic_turns_it_on(call):
    token = _tokens(call, "a1")["a1"]
    assert _save(call, public={"show_owner_phone": True}) == 200
    r = call(None, "GET", f"/public/animal/{token}")
    assert r.json()["owner_phone"] == "07701234567" and "شارع 14" not in r.text
    assert _save(call, public={}) == 200
    assert "07701234567" not in call(None, "GET", f"/public/animal/{token}").text


def test_element_and_theme_choices_are_saved(call):
    block = {"x": 1, "y": 2, "w": 30, "h": 10, "fs": 3, "show": True, "color": "#ff0000", "bg": "", "align": "end", "bold": True, "text": "نص"}
    assert _save(call, layouts={"idfront": {"text1": block}}, themes={"id": {"primary": "#123456"}}, labels={"code": "رقم"}) == 200
    card = call("vet", "GET", "/me").json()["clinic"]["vaccine_card"]
    assert card["layouts"]["idfront"]["text1"].items() >= block.items()
    assert (card["themes"]["id"]["primary"], card["themes"]["id"]["accent"], card["labels"]) == ("#123456", None, {"code": "رقم"})


def test_text_and_spacing_choices_are_saved(call):
    block = {"x": 1, "y": 2, "w": 30, "h": 10, "font": "reem", "fs2": 1.2, "lh": 1.5, "ls": 0.1, "ws": 0.5, "gap": 0.3, "lw": 35, "pad": 1, "radius": 2, "bw": 0.3, "bc": "#112233", "text2": "سطر"}
    look = {"font": "amiri", "scale": 1.1, "lh": 1.4, "ls": 0, "ws": 0.2, "frame_w": 1, "corner": 8, "mark": False}
    assert _save(call, layouts={"idfront": {"animal": block}}, themes={"id": look}) == 200
    card = call("vet", "GET", "/me").json()["clinic"]["vaccine_card"]
    assert card["layouts"]["idfront"]["animal"].items() >= block.items() and card["themes"]["id"].items() >= look.items()
    assert _save(call, themes={"id": {"font": "comic"}}) == 422 and _save(call, themes={"id": {"scale": 9}}) == 422


def test_style_of_each_field_is_saved(call):
    own = {"color": "#112233", "bg": "#fff4d6", "fs": 1.5, "bold": False, "font": "reem", "align": "end", "lh": 1.2, "ls": 0.1, "ws": 0.3, "w": 40}
    table = {"id": "t", "line_w": 0.5, "head_pad": 2, "cell_pad": 1, "st": {"title": own}, "cols": [{"label": "التاريخ", "st": {"head": own, "cell": {"fs": 0.8}}}]}
    items = {"id": "a", "kind": "list", "x": 5, "y": 5, "w": 90, "h": 40, "lw": 0.4, "gap": 10, "lh": 1.5, "rows": [{"label": "العنوان", "st": {"value": own}}]}
    assert _save(call, parts={"f:code:label": own}, themes={"id": {"parts": {"f:name:value": own}}}, luxe={"tables": [table], "pages": {"clinic": {"els": [items]}}}) == 200
    card = call("vet", "GET", "/me").json()["clinic"]["vaccine_card"]
    t, e = card["luxe"]["tables"][0], card["luxe"]["pages"]["clinic"]["els"][0]
    assert card["parts"]["f:code:label"] == own == card["themes"]["id"]["parts"]["f:name:value"] == t["st"]["title"] == t["cols"][0]["st"]["head"] == e["rows"][0]["st"]["value"]
    assert (t["line_w"], t["cols"][0]["st"]["cell"]["fs"], e["lw"], e["gap"], e["lh"]) == (0.5, 0.8, 0.4, 10, 1.5)
    assert _save(call, parts={"clinic": {"color": "red;"}}) == 422 and _save(call, parts={"clinic": {"fs": 90}}) == 422


@pytest.mark.parametrize("bad", [
    {"bg": "url(x)"}, {"stamp": "https://evil.example/x.png"}, {"themes": {"id": {"primary": "red"}}},
    {"layouts": {"a4": {"text1": {"x": 0, "y": 0, "w": 1, "h": 1, "color": "red;"}}}}, {"public": {"sections": [{"key": "owner_phone"}]}},
])
def test_bad_design_is_refused(call, bad):
    assert _save(call, **bad) == 422
