# مپ کاربران دیدبان → ایمیل سازمانی

تاریخ تأیید: 2026-12-01 (Asia/Tehran)

`userId` (UUID) عوض نمی‌شود تا گزارش‌ها و صندوق پیشنهادات حفظ شوند.

| username فعلی | email سازمانی | نقش | توضیح |
|---|---|---|---|
| `admin` | `reza@smartx.ir` | superadmin | همان سوپرادمین؛ break-glass محلی می‌ماند |
| `danial` | `danial@smartx.ir` | admin | |
| `hadis` | `hadis@smartx.ir` | admin | |
| `hamed` | `hamed.b@smartx.ir` | admin | |
| `ahmad` | `ahmad@smartx.ir` | admin | |
| `mehrad` | `mehrad@smartx.ir` | user | |
| `sepand` | `sepand@smartx.ir` | user | |
| `mohammad` | `mohammad@smartx.ir` | user | |
| `operator1` | `mahak@smartx.ir` | user | یوزرنیم محلی ≠ پیشوند ایمیل |
| `test` | — | — | **حذف شد**؛ ۱ گزارش به `admin`/`reza` منتقل شد |

اعمال روی سرور: `deploy/migrate-sso-emails.py` (بکاپ `users.json.bak-sso-*`).

بعد از OIDC: لینک با ترتیب `oidcSub` ← `smxGuid` ← `email` (verified).
