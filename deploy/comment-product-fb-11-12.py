#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""کامنت حکم روی FB-11 (بازه به‌ازای بخش) و FB-12 (تنظیمات برند باشگاه)."""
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

UPDATES = {
    "11": {
        "status": "in_progress",
        "public": (
            "بررسی محصولی شد.\n"
            "درخواست فیلتر بازهٔ جدا برای هر بخش درست و کاربردی است "
            "(مثلاً اعتبار یک‌ماهه در برابر یک‌ساله).\n"
            "الان گزارش یک بازهٔ سراسری دارد؛ بازهٔ per-section نیاز به تغییر UI ویزارد + "
            "API هر بخش دارد. فاز ۱ در بک‌لاگ: انتخاب بازهٔ فرعی فقط برای بخش‌های مالی/اعتبار "
            "روی همان صفحهٔ گزارش. هنوز پیاده‌سازی کامل نشده — وضعیت در حال بررسی می‌ماند."
        ),
        "admin": (
            "[ادمین] FB-۱۱ / سابق FB-42B22E. دامنه: Home/Report period سراسری → "
            "پیشنهاد override per featureId در querystring/API "
            "(/api/report/section?from&to جدا). ریسک: مقایسهٔ لودرها و کش گزارش. "
            "پیشنهاد فازبندی؛ فیکس کامل این نوبت انجام نشد."
        ),
    },
    "12": {
        "status": "done",
        "public": (
            "انجام شد و روی سرور آمد.\n"
            "مواردی که گفتید (اعتبار روی فاکتور تخفیف‌دار، فقط فاکتور تسویه‌شده، "
            "سقف اعتبار) الان داخل بخش «تنظیمات برند» گزارش دیده می‌شود.\n"
            "برای نوع بررسی «تماس بعد تمدید» این بخش از قبل در پیش‌فرض روشن بود؛ "
            "الان محتوایش برای چک کارشناس کامل‌تر است.\n"
            "نمونه کافه داژو (قفل ۹۱۶۳۴۸): تخفیف‌دار=خیر · فقط تسویه=بله · سقف‌ها صفر/بدون سقف."
        ),
        "admin": (
            "[ادمین] FB-۱۲ / سابق FB-1D013F. منبع: SmartwifiCustomerClub.dbo.Brands "
            "(HasDicountCanGetCredit, JustPaid, MaxDynamicCredit, MaxGenerateCredit, "
            "MaxUsableCredit, MaxCreditUsablePerDay, MinFacturePriceToCalc). "
            "brandSettings loader غنی شد؛ after-renewal از قبل brandSettings=defaultOn."
        ),
    },
}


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
    for it in store.get("items") or []:
        rule = UPDATES.get(str(it.get("id")))
        if not rule:
            continue
        marker = rule["public"].split("\n", 1)[0]
        if not any(marker[:20] in (c.get("body") or "") for c in it.get("comments") or []):
            add_comment(it, rule["public"], "public")
            add_comment(it, rule["admin"], "admin")
        old = it.get("status")
        it["status"] = rule["status"]
        it["updatedAt"] = now
        if old != rule["status"]:
            it.setdefault("activity", []).append(
                {
                    "id": str(uuid4()),
                    "at": now,
                    "userId": actor["userId"],
                    "username": actor["username"],
                    "displayName": actor["displayName"],
                    "action": "status",
                    "detail": f"تغییر وضعیت به {rule['status']}",
                }
            )
        print("OK", it.get("id"), it.get("title"), "->", rule["status"])
    FB.write_text(json.dumps(store, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
