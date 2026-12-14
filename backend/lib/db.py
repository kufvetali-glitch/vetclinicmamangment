"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "status_checks": [IndexModel([("timestamp", DESCENDING)], name="timestamp_desc")],
    "members": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                IndexModel([("user_id", ASCENDING)], name="user_id"),
                IndexModel([("email", ASCENDING)], name="email"),
                IndexModel([("clinic_id", ASCENDING), ("created_at", ASCENDING)], name="clinic_created")],
    "clinics": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "audit_logs": [IndexModel([("clinic_id", ASCENDING), ("at", DESCENDING)], name="clinic_at")],
    "conflicts": [IndexModel([("clinic_id", ASCENDING), ("resolved", ASCENDING), ("created_at", DESCENDING)], name="clinic_open")],
    "history": [IndexModel([("clinic_id", ASCENDING), ("record_id", ASCENDING)], name="clinic_record")],
    "reminder_log": [IndexModel([("key", ASCENDING)], name="key", unique=True),
                     IndexModel([("clinic_id", ASCENDING), ("sent_at", DESCENDING)], name="clinic_sent")],
    "cron_runs": [IndexModel([("run_id", ASCENDING)], name="run_id", unique=True)],
    "confirmations": [IndexModel([("token", ASCENDING)], name="token", unique=True),
                      IndexModel([("key", ASCENDING)], name="key", unique=True)],
}
for _c in ["owners", "animals", "visits", "vaccinations", "prescriptions", "products", "stock_moves",
           "invoices", "payments", "expenses", "attachments"]:
    INDEXES[_c] = [IndexModel([("id", ASCENDING)], name="id", unique=True),
                   IndexModel([("clinic_id", ASCENDING), ("seq", ASCENDING)], name="clinic_seq")]


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
