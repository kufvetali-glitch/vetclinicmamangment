"""Test helper: python tests/clerk_token.py <email> [token|ticket]
Creates the Clerk dev user if missing, prints a session JWT (API) or a sign-in ticket (UI)."""
import os, json, sys, urllib.request, urllib.parse
from dotenv import load_dotenv

load_dotenv("/app/backend/.env")
SK = os.environ["CLERK_SECRET_KEY"]


def bapi(path, body=None, method="POST"):
    req = urllib.request.Request("https://api.clerk.com/v1" + path, data=json.dumps(body).encode() if body is not None else None, method=method,
                                 headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "emergent-test"})
    return json.load(urllib.request.urlopen(req))


def user_for(email):
    found = bapi(f"/users?email_address={urllib.parse.quote(email)}", None, "GET")
    return found[0] if found else bapi("/users", {"email_address": [email], "password": "VetPro-Test-2026!", "skip_password_checks": True})


if __name__ == "__main__":
    u = user_for(sys.argv[1])
    if (sys.argv[2] if len(sys.argv) > 2 else "token") == "ticket":
        print(bapi("/sign_in_tokens", {"user_id": u["id"], "expires_in_seconds": 900})["token"])
    else:
        s = bapi("/sessions", {"user_id": u["id"]})
        print(bapi(f"/sessions/{s['id']}/tokens", {"expires_in_seconds": 900})["jwt"])
