#!/usr/bin/env python3
"""Ensure OIDC placeholder env exists on prod without enabling until secret is set."""
import secrets
from pathlib import Path

ENV = Path("/var/www/monitoring/.env")
text = ENV.read_text(encoding="utf-8") if ENV.exists() else ""

def has(key: str) -> bool:
    for line in text.splitlines():
        if line.strip().startswith(key + "="):
            return True
    return False

lines = []
if not has("SESSION_SECRET"):
    lines.append(f"SESSION_SECRET={secrets.token_urlsafe(48)}")
if not has("OIDC_ENABLED"):
    lines.append("OIDC_ENABLED=0")
if not has("OIDC_ISSUER"):
    lines.append("OIDC_ISSUER=https://sso.backoffice.smartx.ir/realms/smartx")
if not has("OIDC_CLIENT_ID"):
    lines.append("OIDC_CLIENT_ID=smx-didban")
if not has("OIDC_CLIENT_SECRET"):
    lines.append("OIDC_CLIENT_SECRET=")
if not has("OIDC_SCOPES"):
    lines.append("OIDC_SCOPES=openid")
if not has("PUBLIC_APP_ORIGIN"):
    lines.append("PUBLIC_APP_ORIGIN=")
if not has("GLOBAL_PROFILE_ENFORCE"):
    lines.append("GLOBAL_PROFILE_ENFORCE=0")

if lines:
    block = "\n# --- Home SSO / Didban OIDC ---\n" + "\n".join(lines) + "\n"
    ENV.write_text(text.rstrip() + "\n" + block, encoding="utf-8")
    print("APPENDED", len(lines), "keys")
else:
    print("OK already present")

# never print secrets
print("OIDC_ENABLED line:", next((l for l in ENV.read_text(encoding='utf-8').splitlines() if l.startswith('OIDC_ENABLED=')), '?'))
print("has_secret", has("OIDC_CLIENT_SECRET") or "OIDC_CLIENT_SECRET=" in ENV.read_text(encoding="utf-8"))
