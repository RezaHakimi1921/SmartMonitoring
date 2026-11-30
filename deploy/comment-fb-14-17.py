#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""کامنت حکم FB-14..17 + بستن باگ‌های فیکس‌شده."""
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

UPDATES = [
    {
        "ids": ("15",),
        "status": "done",
        "public": (
            "باگ تأیید و اصلاح شد.\n"
            "علت: دیدبان اسمارت‌بلاک را برای کل برند می‌شمرد، "
            "ولی در باشگاه فقط اعضای همان شعبه دیده می‌شود "
            "(مثال تالار یزد بیرونبر: ۸ نفر درست، عدد قبلی ۱۴۱ مال کل برند بود).\n"
            "الان شمارش مثل پنل باشگاه روی همان شعبه است."
        ),
        "admin": (
            "[ادمین] قبل: COUNT SmartBlockCustomerLogs WHERE BrandId و Archived=0 "
            "(BrandId=66 → blocked=141). بعد: JOIN CustomerClubNews روی BranchId شعبه "
            "(همان USP_GetSmartBlockedList). نمونه قفل 9199181 → BranchId=8352 → blocked=8."
        ),
    },
    {
        "ids": ("16",),
        "status": "done",
        "public": (
            "تغییر درست بود و اصلاح شد.\n"
            "عدد «از دست‌رفته ماه آخر» همان ماه شمسی آخر است (مثلاً ۱٬۱۶۱).\n"
            "در «۱ ماه اخیر» بازه معمولاً دو ماه شمسی را لمس می‌کند و جمع کامل هر دو ماه "
            "اشتباه می‌شد (۱٬۰۰۹+۱٬۱۶۱=۲٬۱۷۰).\n"
            "الان فقط ماه‌های کامل داخل بازه جمع می‌شوند؛ اگر ماه کاملی نباشد "
            "همان عدد ماه آخر نشان داده می‌شود تا با «ماه آخر» یکی باشد."
        ),
        "admin": (
            "[ادمین] قبل: SUM(LostThisMonth) برای همه YearMonth بین fromYm..toYm. "
            "بعد: فقط ماه‌هایی که از روز ۱ تا آخر ماه داخل [fromKey,toKey] هستند؛ "
            "اگر FullMonthCount=0 → fallback LostThisMonth آخرین ماه. "
            "نمونه Branchid=12473 (بیرونبر): 140508+140509=2170؛ ماه‌آخر 140509=1161."
        ),
    },
    {
        "ids": ("14",),
        "status": "open",
        "public": (
            "پیشنهاد پذیرفته شد و در صف بهبود است.\n"
            "هدف: موقع ساخت/ارسال PDF بتوانید بخش‌های مهم را انتخاب کنید "
            "(مثلاً اشتراک، ایونت، مشتری ازدست‌رفته، مشارکت، شارژ، قطعی) "
            "تا گزارش کوتاه‌تر برای مدیر برود.\n"
            "فعلاً می‌توانید از مراحل گزارش فقط بخش‌های لازم را نگه دارید؛ "
            "انتخابگر اختصاصی PDF در نسخه بعدی می‌آید."
        ),
        "admin": (
            "[ادمین] Product backlog: PDF section picker در SendStep / ساخت PDF. "
            "مرتبط با FB-5 (اولویت نکات گزارش). وضعیت open ماند تا پیاده‌سازی."
        ),
    },
    {
        "ids": ("17",),
        "status": "open",
        "public": (
            "پیشنهاد محصولی پذیرفته شد.\n"
            "الان در «نکات پیگیری» چند مورد مربوط به شروط هست "
            "(شرط بدون گروه، بدون پروفایل، متن پیام، نوع سفارش، تولید اعتبار).\n"
            "گزارش اختصاصی‌تر برای صحت متن/پارامتر/گروه/پروفایل شروط "
            "در صف بهبود ثبت شد تا در نسخه بعد کامل‌تر شود."
        ),
        "admin": (
            "[ادمین] Product: بخش/گزارش صحت شروط باشگاه. "
            "پوشش جزئی فعلی: DiagType 27–32 و 33 در diagCatalog. "
            "نیاز محصول: گزارش یکپارچه متن پارامتر + گروه + پروفایل. open تا پیاده‌سازی."
        ),
    },
]


def add_comment(item: dict, body: str, visibility: str) -> None:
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
            "detail": (f"[ادمین] {body}" if visibility == "admin" else body)[:200],
        }
    )


def main() -> None:
    store = json.loads(FB.read_text(encoding="utf-8"))
    items = store.get("items") or []
    touched = []
    for rule in UPDATES:
        hit = next((i for i in items if str(i.get("id") or i.get("key") or "") in rule["ids"]), None)
        if not hit:
            print("MISS", rule["ids"])
            continue
        marker = rule["public"][:40]
        already = any(marker in (c.get("body") or "") for c in hit.get("comments") or [])
        if not already:
            add_comment(hit, rule["public"], "public")
            add_comment(hit, rule["admin"], "admin")
        hit["status"] = rule["status"]
        hit["updatedAt"] = now
        touched.append(f"FB-{hit.get('id')} → {rule['status']}")
    FB.write_text(json.dumps(store, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("OK", ", ".join(touched))


if __name__ == "__main__":
    main()
