#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""کامنت دربارهٔ نمایش اسکرین FB-22؛ خود درخواست متن/ایموجی باز می‌ماند."""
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
    "اسکرین‌های این مورد از اول ذخیره شده بود (۳ عکس)؛ "
    "مشکل از نمایش در صندوق ادمین بود که پیوست را نشان نمی‌داد.\n"
    "الان در همان صفحهٔ جزئیات، زیر متن پیشنهاد، بندانگشتی اسکرین‌ها دیده می‌شود "
    "و با کلیک بزرگ می‌شود.\n"
    "خود درخواست شما دربارهٔ علامت‌گذاری نقاط قوت/ضعف در متن نهایی هنوز باز است و جدا پیگیری می‌شود."
)
ADMIN = (
    "[ادمین] ریشه: FeedbackPage (مسیر /feedback/:id) تصاویر active.images را رندر نمی‌کرد؛ "
    "فقط مودال «ویرایش / اسکرین». فایل‌ها در data/feedback-files موجود: "
    "c866ee44…, 53ad4ab1…, 6e42c17e…. فیکس: attachRow + FeedbackImageModal + بج تعداد در لیست. "
    "status این FB برای درخواست محصول (ایموجی متن نهایی) open ماند."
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


def main():
    store = json.loads(FB.read_text(encoding="utf-8"))
    hit = next((i for i in store.get("items") or [] if str(i.get("id")) == "22"), None)
    if not hit:
        print("MISS")
        return
    marker = "اسکرین‌های این مورد از اول ذخیره شده بود"
    if not any(marker in (c.get("body") or "") for c in hit.get("comments") or []):
        add_comment(hit, PUBLIC, "public")
        add_comment(hit, ADMIN, "admin")
    hit["updatedAt"] = now
    # keep open — product request still pending
    FB.write_text(json.dumps(store, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("OK FB-22 commented, status=", hit.get("status"))


if __name__ == "__main__":
    main()
