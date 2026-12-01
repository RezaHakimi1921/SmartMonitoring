#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Link Didban users to org emails; delete test; keep user UUIDs."""
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

DATA = Path("/var/www/monitoring/data")
USERS = DATA / "users.json"
FEEDBACK = DATA / "feedback.json"
REPORTS = DATA / "reports.json"

EMAIL_MAP = {
    "danial": "danial@smartx.ir",
    "hadis": "hadis@smartx.ir",
    "hamed": "hamed.b@smartx.ir",
    "ahmad": "ahmad@smartx.ir",
    "mehrad": "mehrad@smartx.ir",
    "sepand": "sepand@smartx.ir",
    "mohammad": "mohammad@smartx.ir",
    "operator1": "mahak@smartx.ir",
    "admin": "reza@smartx.ir",
}

DELETE_USERNAMES = {"test"}


def load(path: Path):
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> None:
    now = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    bak = USERS.with_suffix(f".json.bak-sso-{now}")
    shutil.copy2(USERS, bak)
    print("backup", bak)

    store = load(USERS)
    users = store.get("users") or []
    sessions = store.get("sessions") or []

    by_name = {u.get("username"): u for u in users}
    deleted_ids = []
    for uname in DELETE_USERNAMES:
        u = by_name.get(uname)
        if u:
            deleted_ids.append(u["id"])
            print("DELETE", uname, u["id"], u.get("displayName"))

    # ownership check
    fb = load(FEEDBACK) or {}
    fb_items = fb.get("items") or []
    rp = load(REPORTS)
    reports = []
    if isinstance(rp, dict):
        reports = rp.get("items") or rp.get("reports") or []
    elif isinstance(rp, list):
        reports = rp

    for uid in deleted_ids:
        fb_n = sum(1 for i in fb_items if i.get("userId") == uid)
        rp_n = sum(
            1
            for r in reports
            if r.get("userId") == uid or r.get("lastActorUserId") == uid
        )
        print(f"orphan_check userId={uid} feedback={fb_n} reports={rp_n}")

    new_users = []
    for u in users:
        uname = (u.get("username") or "").strip().lower()
        if uname in DELETE_USERNAMES:
            continue
        email = EMAIL_MAP.get(uname)
        if email:
            u["email"] = email
            u["emailVerified"] = True
            # superadmin local username stays usable as break-glass alias;
            # preferred SSO identity is email / later oidcSub
            if uname == "admin":
                u["displayName"] = u.get("displayName") or "رضا"
                u["ssoPreferredUsername"] = "reza"
            print("LINK", uname, "→", email, "id=", u["id"])
        else:
            print("SKIP_NO_MAP", uname)
        new_users.append(u)

    deleted_set = set(deleted_ids)
    new_sessions = [s for s in sessions if s.get("userId") not in deleted_set]

    store["users"] = new_users
    store["sessions"] = new_sessions
    store["ssoEmailLinkedAt"] = datetime.now(timezone.utc).strftime(
        "%Y-%m-%dT%H:%M:%S.%f"
    )[:-3] + "Z"
    USERS.write_text(json.dumps(store, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print("DONE users=", len(new_users), "sessions=", len(new_sessions))
    for u in new_users:
        print(
            "-",
            u.get("username"),
            u.get("email"),
            u.get("role"),
            u.get("id")[:8],
        )


if __name__ == "__main__":
    main()
