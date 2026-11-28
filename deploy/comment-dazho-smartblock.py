#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""کامنت حکم اصلاح اسمارت‌بلاک (مسدود vs مشکوک) روی FB مربوطه."""
import json
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

FB = Path("/var/www/monitoring/data/feedback.json")
now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
actor = {
    "userId": "system-fix",
    "username": "onyx",
    "displayName": "پشتیبانی دیدبان",
}

PUBLIC = (
    "اصلاح دوم اعمال شد.\n"
    "پنل باشگاه «مسدود شده» را فقط وقتی می‌شمرد که نوع مسدود باشد و هنوز رفع نشده.\n"
    "دیدبان قبلاً همهٔ لاگ‌های فعال (مشکوک+مسدود+رفع‌شده) را یکی می‌کرد؛ "
    "برای کافه داژو حدود ۲۵۹ نشان می‌داد در حالی که مسدود فعال ۰ است.\n"
    "الان سه عدد جداست: مسدود فعال، مشکوک فعال، رفع مسدودی — مطابق فیلترهای همان صفحهٔ اسمارت‌بلاک."
)
ADMIN = (
    "[ادمین] BrandPanel filter: مسدود=SmartBlockTypeId>=4 AND Trusted=0 AND Archived=0؛ "
    "مشکوک=TypeId<4؛ رفع=TypeId>=4 AND Trusted=1. "
    "نمونه کافه داژو BrandId=2339 BranchId=6098 → blocked=0 suspicious=218 unblocked=41."
)


def add_comment(item, body, visibility):
    cid = str(uuid4())
    item.setdefault("comments", []).append(
        {
            "id": cid,
            "at": now,
            "userId": actor["userId"],
            "username": actor["username"],
            "displayName": actor["displayName"],
            "body": body,
            "visibility": visibility,
        }
    )
    item.setdefault("activity", []).append(
        {
            "id": str(uuid4()),
            "at": now,
            "userId": actor["userId"],
            "username": actor["username"],
            "displayName": actor["displayName"],
            "action": "comment",
            "detail": (f"[ادمین] {body}" if visibility == "admin" else body)[:200],
        }
    )


def main():
    store = json.loads(FB.read_text(encoding="utf-8"))
    hit = None
    for it in store.get("items") or []:
        title = it.get("title") or ""
        iid = str(it.get("id") or "")
        if iid in ("13",) or "اسمارت" in title or "بلاک" in title:
            if "دژاوو" in title or "داژو" in title or iid == "13":
                hit = it
                break
    if not hit:
        # fallback: any smartblock bug
        for it in store.get("items") or []:
            if "اسمارت" in (it.get("title") or "") or "بلاک" in (it.get("title") or ""):
                hit = it
                break
    if not hit:
        raise SystemExit("no smartblock feedback found")
    already = any("اصلاح دوم اعمال شد" in (c.get("body") or "") for c in hit.get("comments") or [])
    if not already:
        add_comment(hit, PUBLIC, "public")
        add_comment(hit, ADMIN, "admin")
    hit["status"] = "done"
    hit["updatedAt"] = now
    FB.write_text(json.dumps(store, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("OK", hit.get("id"), hit.get("title"), "comments", len(hit.get("comments") or []))


if __name__ == "__main__":
    main()
