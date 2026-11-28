#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""کامنت حکم نهایی روی FB-11 — بازه به‌ازای بخش + ذخیره برای مقایسه."""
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
    "انجام شد و روی سرور آمد.\n"
    "الان روی هر بخش گزارش می‌توانید بازهٔ جدا بگذارید "
    "(مثلاً اعتبار یک‌ماهه در برابر یک‌ساله) بدون عوض کردن بازهٔ کل گزارش.\n"
    "دکمهٔ «ذخیره برای مقایسه» همان اعداد را نگه می‌دارد تا بعد از عوض کردن بازه "
    "کنار هم ببینید. ذخیره فقط روی مرورگر شماست."
)
ADMIN = (
    "[ادمین] FB-۱۱ / سابق FB-42B22E. UI: SectionPeriodBar + SectionComparePanel؛ "
    "state: sectionPeriods[featureId] override روی fetchSection(period/from/to)؛ "
    "اسنپ‌شات: localStorage didban.sectionSnapshots.v1 (حداکثر ۵ تا به‌ازای شعبه+بخش). "
    "بخش‌های غیرحساس به بازه با برچسب «وضعیت لحظه‌ای» مشخص می‌شوند."
)
MARKER = "انجام شد و روی سرور آمد.\nالان روی هر بخش گزارش"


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
        if str(it.get("id")) != "11":
            continue
        if not any(MARKER[:30] in (c.get("body") or "") for c in it.get("comments") or []):
            add_comment(it, PUBLIC, "public")
            add_comment(it, ADMIN, "admin")
        old = it.get("status")
        it["status"] = "done"
        it["updatedAt"] = now
        if old != "done":
            it.setdefault("activity", []).append(
                {
                    "id": str(uuid4()),
                    "at": now,
                    "userId": actor["userId"],
                    "username": actor["username"],
                    "displayName": actor["displayName"],
                    "action": "status",
                    "detail": "تغییر وضعیت به done",
                }
            )
        print("OK", it.get("id"), it.get("title"), "-> done")
    FB.write_text(json.dumps(store, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
