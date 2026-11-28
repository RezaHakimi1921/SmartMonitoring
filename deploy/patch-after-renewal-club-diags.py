#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""پیش‌فرض نکات پیگیری «تماس بعد تمدید» را با چک‌های Brands (۹۰۱–۹۰۷) به‌روز می‌کند."""
import json
from pathlib import Path

CFG = Path("/var/www/monitoring/data/monitoring-config.json")
CLUB = [901, 902, 903, 904, 905, 906, 907]

cfg = json.loads(CFG.read_text(encoding="utf-8"))
changed = False
for t in cfg.get("reviewTypes") or []:
    if t.get("id") != "after-renewal":
        continue
    cur = list(t.get("diagDefaults") or [])
    for x in CLUB:
        if x not in cur:
            cur.append(x)
            changed = True
    t["diagDefaults"] = sorted(cur)
    print("after-renewal diagDefaults=", t["diagDefaults"])
if changed:
    CFG.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("patched")
else:
    print("already ok")
