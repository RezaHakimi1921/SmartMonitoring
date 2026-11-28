#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""کامنت حکم روی باگ‌های عدم‌تطابق اینسایت + بستن وضعیت."""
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

# تطبیق با UUID قدیمی (پیشوند FB) یا عنوان
UPDATES = [
    {
        "id_prefixes": ("f97ec1",),
        "title_any": ("بلوط", "بدون شارژ"),
        "status": "done",
        "public": (
            "بررسی شد و اصلاح روی سرور آمد.\n"
            "علت اختلاف با اینسایت: دیدبان روز بدون شارژ را با جمع ماهانه می‌شمرد "
            "و ماه ناقص را کامل حساب می‌کرد (مثلاً ۷۲ به‌جای حدود ۴۲).\n"
            "الان مثل اینسایت، فقط روزهای واقعی داخل همان بازه شمرده می‌شود.\n"
            "شماره باگ‌ها هم از این به بعد عددی متوالی است (FB-۱، FB-۲، …)."
        ),
        "admin": (
            "[ادمین] قبل: SUM(V_BI_BranchSmsCharge.CountDayWithoutCharge) با فیلتر YearMonth "
            "→ over-count ماه ناقص. بعد: COUNT(*) از Fact_Branch با SmsChargeCount < 0 و "
            "DateKey BETWEEN fromKey AND toKey. نمونه فست‌فود بلوط BranchKey=5070."
        ),
    },
    {
        "id_prefixes": ("49644b",),
        "title_any": ("دژاوو", "اسمارت"),
        "status": "done",
        "public": (
            "بررسی شد و اصلاح روی سرور آمد.\n"
            "علت: دیدبان تعداد را از لیست بلاک شماره می‌خواند (برای دژاوو صفر بود)، "
            "در حالی که اینسایت از لاگ اسمارت‌بلاک می‌خواند (حدود ۲–۳ مورد فعال).\n"
            "الان منبع با اینسایت یکی است و تفکیک نوع (مشکوک/مسدود) هم نشان داده می‌شود."
        ),
        "admin": (
            "[ادمین] قبل: COUNT BlockedNumbers WHERE BrandId. بعد: COUNT SmartBlockCustomerLogs "
            "WHERE BrandId AND Archived=0 + GROUP BY SmartBlockTypes.Name. "
            "نمونه دژاوو BrandId=3589 → فعال ۲، کل با آرشیو ۳."
        ),
    },
]


def matches(item: dict, rule: dict) -> bool:
    iid = str(item.get("id") or "").replace("-", "").lower()
    for p in rule["id_prefixes"]:
        if iid.startswith(p.lower()):
            return True
    title = (item.get("title") or "") + " " + (item.get("body") or "")
    keys = rule.get("title_any") or ()
    if keys and all(k in title for k in keys):
        return True
    # عنوان بلوط + شارژ / دژاوو + بلاک
    if "بلوط" in title and ("شارژ" in title or "مطابقت" in title):
        if rule["id_prefixes"][0].startswith("f97"):
            return True
    if "دژاوو" in title and ("بلاک" in title or "اسمارت" in title):
        if rule["id_prefixes"][0].startswith("496"):
            return True
    return False


def add_comment(item: dict, body: str, visibility: str) -> None:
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


def main() -> None:
    store = json.loads(FB.read_text(encoding="utf-8"))
    items = store.get("items") or []
    touched = []
    for rule in UPDATES:
        hit = next((i for i in items if matches(i, rule)), None)
        if not hit:
            print("MISS", rule["id_prefixes"][0])
            continue
        # جلوگیری از کامنت تکراری همین حکم
        already = any(
            "اصلاح روی سرور آمد" in (c.get("body") or "")
            for c in hit.get("comments") or []
        )
        if not already:
            add_comment(hit, rule["public"], "public")
            add_comment(hit, rule["admin"], "admin")
        old = hit.get("status")
        hit["status"] = rule["status"]
        hit["updatedAt"] = now
        if old != rule["status"]:
            hit.setdefault("activity", []).append(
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
        touched.append(f"{hit.get('id')} :: {hit.get('title')}")
        print("OK", hit.get("id"), hit.get("title"), "->", rule["status"])

    FB.write_text(
        json.dumps(store, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print("touched", len(touched))
    for t in touched:
        print(" ", t)


if __name__ == "__main__":
    main()
