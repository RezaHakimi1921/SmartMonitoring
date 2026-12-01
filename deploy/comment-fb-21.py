#!/usr/bin/env python3
# -*- coding: utf-8 -*-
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
    "باگ تأیید و اصلاح شد.\n"
    "علت: امتیاز «عملکرد از ۱۰۰» از میانگین درصدها ساخته می‌شد و اگر "
    "مثلاً اشتراک‌گیری به‌خاطر داده بیش از ۱۰۰٪ می‌شد، عدد کلی هم بالای ۱۰۰ می‌رفت "
    "(مثل کافه موج: ۱۰۱).\n"
    "الان هر درصد حداکثر ۱۰۰ حساب می‌شود و خود امتیاز نهایی هم بین ۰ تا ۱۰۰ می‌ماند."
)
ADMIN = (
    "[ادمین] ReportSummaryView.overallScore: parseFaNumber + فقط درصدهای مثبت؛ "
    "clamp هر ورودی و خروجی به [0,100]. loaders: Math.min(100, …) روی sat/engage/sub/useRate. "
    "نمونه FB-21 کافه موج BrandId≈10629."
)


def add_comment(item, body, visibility):
    item.setdefault("comments", []).append(
        {
            "id": str(uuid4()),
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
            "detail": body[:200],
        }
    )


def main():
    store = json.loads(FB.read_text(encoding="utf-8"))
    hit = next((i for i in store.get("items") or [] if str(i.get("id")) == "21"), None)
    if not hit:
        print("MISS")
        return
    if not any("اصلاح شد" in (c.get("body") or "") for c in hit.get("comments") or []):
        add_comment(hit, PUBLIC, "public")
        add_comment(hit, ADMIN, "admin")
    hit["status"] = "done"
    hit["updatedAt"] = now
    FB.write_text(json.dumps(store, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("OK FB-21 done")


if __name__ == "__main__":
    main()
