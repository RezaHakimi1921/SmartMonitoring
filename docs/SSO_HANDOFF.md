# درخواست ثبت کلاینت SSO برای دیدبان

برای تیم Home / Keycloak

| فیلد | مقدار |
|---|---|
| slug | `didban` |
| nameFa | دیدبان |
| kind | `oidc` |
| oidcClientId | `smx-didban` |
| roles | `superadmin`, `admin`, `user` (نقش داخل خود دیدبان می‌ماند؛ ACL کاشی در Home) |

## دامنه (باید HTTPS باشد)

فعلاً پنل روی `http://192.168.210.196/monitoring/` است. برای SSO دامنهٔ نهایی لازم است، پیشنهاد:

`https://didban.backoffice.smartx.ir`

(اگر دامنهٔ دیگری است همین‌جا عوض شود.)

با فرض `PUBLIC_APP_ORIGIN=https://didban.backoffice.smartx.ir` و `MONITORING_BASE=/monitoring`:

| URI | مقدار دقیق |
|---|---|
| Redirect | `https://didban.backoffice.smartx.ir/monitoring/api/auth/oidc/callback` |
| Post-logout | `https://didban.backoffice.smartx.ir/monitoring/` |
| Back-channel logout | `https://didban.backoffice.smartx.ir/monitoring/api/auth/oidc/backchannel-logout` |

اگر nginx اپ را روی root دامنه بدون `/monitoring` سرو کند، `/monitoring` از سه URI بالا حذف شود و `MONITORING_BASE=` خالی/ `/` تنظیم شود.

## کارهای تیم SSO

1. ساخت کلاینت `smx-didban` (کپی از `smx-subscriptions`، PKCE S256، confidential)
2. URIهای بالا
3. `extra_hosts` برای back-channel
4. ثبت اپ در Home (`apps` + اختیاری `app_acl`)
5. `PROFILE_RETURN_ORIGINS` ← origin پنل
6. تحویل امن: `OIDC_CLIENT_ID` + `OIDC_CLIENT_SECRET` (+ اختیاری directory client)

## env سمت دیدبان (بعد از تحویل Secret)

```bash
OIDC_ENABLED=1
OIDC_ISSUER=https://sso.backoffice.smartx.ir/realms/smartx
OIDC_CLIENT_ID=smx-didban
OIDC_CLIENT_SECRET=<from SSO>
OIDC_REDIRECT_URI=https://didban.backoffice.smartx.ir/monitoring/api/auth/oidc/callback
OIDC_POST_LOGOUT_REDIRECT_URI=https://didban.backoffice.smartx.ir/monitoring/
OIDC_SCOPES=openid
SESSION_SECRET=<random 32+ chars>
PUBLIC_APP_ORIGIN=https://didban.backoffice.smartx.ir
MONITORING_BASE=/monitoring
GLOBAL_PROFILE_ENFORCE=0
```

ورود اضطراری: `/monitoring/login?local=1`

مپ کاربران: `docs/SSO_USER_MAP.md`
