---
name: didban-feedback-verdict-comment
description: >-
  After investigating Didban/Monitoring feedback bugs (صندوق پیشنهادات / FB-*),
  always post a visible verdict comment on the ticket itself before finishing.
  Use when fixing or reviewing دیدبان باگ، پیشنهادات، FB-، feedback inbox.
---

# دیدبان — کامنت حکم روی باگ (الزامی)

## گیت سخت

وقتی باگ/پیشنهاد دیدبان (`/feedback`، کلید `FB-…`) را بررسی یا فیکس می‌کنی:

1. **قبل از بستن نوبت** حتماً روی **همان مورد در صندوق پیشنهادات** کامنت بزن تا کاربر در UI ببیند.
2. فقط نوشتن در چت Cursor کافی نیست — حکم باید داخل خود باگ باشد.
3. اگر دیپلوی هم خواسته شد: اول کد را ببر سرور، **بعد** کامنت بزن (و در صورت فیکس قطعی وضعیت را `done` کن).

## محتوای کامنت

| لایه | کجا | محتوا |
|---|---|---|
| **عمومی (public)** | همه می‌بینند | ۱–۳ جمله ساده: چه غلط بود، الان چه شد |
| **ادمین (admin)** | فقط ادمین | منبع/فرمول قبل و بعد + شناسهٔ نمونه |

## ثبت

1. `POST /monitoring/api/feedback/:id/comments`
2. یا اسکریپت `deploy/comment-insight-bugs.py` روی سرور
3. اگر نشد: در چت `SKIPPED` + متن آماده

الگو: `deploy/fix-ca5196-comments.py`، `deploy/comment-insight-bugs.py`
