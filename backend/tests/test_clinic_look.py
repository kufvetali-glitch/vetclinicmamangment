"""Clinic look + who may appoint managers. Runs in-process on an in-memory Mongo
(pip install mongomock-motor), so it needs neither a live server nor Clerk."""

import asyncio
import os

import httpx
import pytest

mongomock_motor = pytest.importorskip("mongomock_motor")
os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
os.environ.setdefault("DB_NAME", "test")

from fastapi import FastAPI, Header  # noqa: E402

from lib import auth, platform  # noqa: E402
from routers import clinic  # noqa: E402

LOOK = {"colors": {"visits": "#112233"}, "names": {"vax": "التطعيم"}, "hidden": ["bills"], "blocks": {"stats": False}}


def _member(mid, role, perms=None):
    return {"id": mid, "user_id": f"u-{mid}", "clinic_id": "c1", "email": f"{mid}@example.com", "first_name": mid, "role": role,
            "permissions": auth.ROLE_DEFAULTS[role] if perms is None else perms, "status": "active", "prefs": {}, "created_at": mid}


@pytest.fixture
def call(monkeypatch):
    db = mongomock_motor.AsyncMongoMockClient()["test"]
    for mod in (auth, platform, clinic):
        monkeypatch.setattr(mod, "db", db)

    async def seed():
        await db.clinics.insert_one({"id": "c1", "name": "عيادة", "status": "active"})
        await db.members.insert_many([_member("owner", "owner"), _member("admin", "admin"), _member("vet", "vet"),
                                      _member("hr", "receptionist", ["view", "staff", "settings"])])
    asyncio.run(seed())

    app = FastAPI()
    app.include_router(clinic.router, prefix="/api")

    async def fake_user(x_user: str = Header()):
        return {"user_id": f"u-{x_user}"}
    app.dependency_overrides[auth.require_user] = fake_user

    def request(user, method, path, body=None):
        async def go():
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t/api") as c:
                return await c.request(method, path, json=body, headers={"x-user": user})
        return asyncio.run(go())
    return request


@pytest.mark.parametrize("user", ["owner", "admin"])
def test_manager_saves_look_for_everyone(call, user):
    assert call(user, "PUT", "/clinic/look", LOOK).status_code == 200
    assert call("vet", "GET", "/me").json()["clinic"]["look"] == LOOK


@pytest.mark.parametrize("user", ["vet", "hr"])  # hr holds the settings permission but is not a manager
def test_others_cannot_save_look(call, user):
    assert call(user, "PUT", "/clinic/look", LOOK).status_code == 403


@pytest.mark.parametrize("bad", [
    {"colors": {"visits": "red;}"}}, {"colors": {"unknown": "#112233"}}, {"names": {"vax": ""}},
    {"names": {"vax": "x" * 25}}, {"hidden": ["home"]}, {"hidden": ["more"]}, {"blocks": {"nope": True}},
])
def test_bad_look_is_refused(call, bad):
    assert call("owner", "PUT", "/clinic/look", bad).status_code == 422


def test_clinic_edit_keeps_look(call):
    call("owner", "PUT", "/clinic/look", LOOK)
    assert call("owner", "PATCH", "/clinic", {"name": "اسم جديد"}).status_code == 200
    c = call("owner", "GET", "/me").json()["clinic"]
    assert (c["name"], c["look"]) == ("اسم جديد", LOOK)


def test_only_managers_appoint_managers(call):
    new = {"email": "new@example.com", "first_name": "جديد", "role": "admin"}
    assert call("hr", "POST", "/staff", new).status_code == 403
    assert call("hr", "PATCH", "/staff/hr", {"role": "admin"}).status_code == 403
    assert call("hr", "PATCH", "/staff/vet", {"role": "admin"}).status_code == 403
    assert call("hr", "PATCH", "/staff/admin", {"status": "disabled"}).status_code == 403
    assert call("hr", "PATCH", "/staff/vet", {"status": "disabled"}).status_code == 200  # ordinary staff still theirs
    assert call("admin", "POST", "/staff", new).json()["role"] == "admin"
    assert call("owner", "PATCH", "/staff/admin", {"role": "vet"}).json()["role"] == "vet"
    assert call("admin", "PUT", "/clinic/look", LOOK).status_code == 403  # access ends with the role
    assert call("hr", "PATCH", "/staff/owner", {"role": "vet"}).status_code == 403
