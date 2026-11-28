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
    "اصلاح شد: این چک‌ها الان در «نکات پیگیری» نوع بررسی «تماس بعد تمدید» هم هستند "
    "(اعتبار روی فاکتور تخفیف‌دار، فقط تسویه‌شده، سقف‌ها، حداقل مبلغ).\n"
    "در ادمین → پیش‌فرض نکات پیگیری → تماس بعد تمدید می‌توانید تیک‌ها را ببینید/عوض کنید.\n"
    "در گزارش، مقدار زنده از تنظیمات برند کنار هر نکته می‌آید."
)
ADMIN = (
    "[ادمین] DiagIdهای سفارشی ۹۰۱–۹۰۷ در diagCatalog + loadClubBrandDiags از Brands. "
    "after-renewal.diagDefaults در catalog/configStore و monitoring-config.json پچ شد."
)


def main():
    store = json.loads(FB.read_text(encoding="utf-8"))
    hit = next((i for i in store.get("items") or [] if str(i.get("id")) == "12"), None)
    if not hit:
        raise SystemExit("FB-12 missing")
    if not any("نکات پیگیری» نوع بررسی" in (c.get("body") or "") for c in hit.get("comments") or []):
        cid = str(uuid4())
        hit.setdefault("comments", []).append(
            {
                "id": cid,
                "at": now,
                "userId": actor["userId"],
                "username": actor["username"],
                "displayName": actor["displayName"],
                "body": PUBLIC,
                "visibility": "public",
            }
        )
        hit.setdefault("comments", []).append(
            {
                "id": str(uuid4()),
                "at": now,
                "userId": actor["userId"],
                "username": actor["username"],
                "displayName": actor["displayName"],
                "body": ADMIN,
                "visibility": "admin",
            }
        )
        hit.setdefault("activity", []).append(
            {
                "id": cid,
                "at": now,
                "userId": actor["userId"],
                "username": actor["username"],
                "displayName": actor["displayName"],
                "action": "comment",
                "detail": PUBLIC[:200],
            }
        )
    hit["status"] = "done"
    hit["updatedAt"] = now
    FB.write_text(json.dumps(store, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("OK 12")


if __name__ == "__main__":
    main()
