# 08 — إضافة مشروع جديد

ثلاث طرق، من الأسهل إلى الأقوى. ابدأ دائماً بالأسهل.

---

## الطريقة ١: بدون أي ملف (`url` / `page`)

إذا كان ما تريد فحصه رابطاً أو صفحة، لا تحتاج إضافة شيء:
```bash
./stress url https://new-project.com/api/health --find-limit
```
```bash
./stress page --page https://new-project.com/dashboard -H "Authorization: Bearer TOKEN" --levels 10,50
```

---

## الطريقة ٢: ملف رحلة (`flow`) — بدون كود

لأي رحلة فيها عدة خطوات، أو دخول، أو بيانات لكل مستخدم، أو ملفات.

**١. أنشئ مجلداً للمشروع:**
```bash
mkdir -p flows/new-project
```

**٢. انسخ أقرب مثال:**
```bash
cp flows/examples/api_login.yaml flows/new-project/checkout.yaml
```

**٣. عدّل الملف:** العنوان، والخطوات، والحقول. كل المفاتيح مشروحة في [04 — رحلة مستخدم](04-flow.md).

**٤. جهّز البيانات إن احتجت** (حسابات اختبار، روابط…) كملف csv بجانب الرحلة:
```
email,password
test1@new-project.com,Pass1234
test2@new-project.com,Pass1234
```
المشروع نفسه يجب أن يملك هذه الحسابات. أنشئها في بيئة الاختبار بأداة المشروع (أمر إداري، سكربت، أو من لوحة التحكم).

**٥. جرّب بمستخدم واحد:**
```bash
./stress flow flows/new-project/checkout.yaml --base-url https://staging.new-project.com --levels 1
```

**٦. افحص:**
```bash
./stress flow flows/new-project/checkout.yaml --base-url https://staging.new-project.com --find-limit
```

### متى لا تكفي ملفات الرحلة؟

- تسجيل دخول يحتاج حساباً (توقيع، تشفير، OAuth بخطوات متصفح).
- قيمة تُحسب من عدة ردود بمنطق معقد.
- قرار في منتصف الرحلة لا يكفيه `when` (مثل: اختر وردية غير ممتلئة، وإن امتلأت أعد المحاولة).

عندها استعمل الطريقة ٣.

---

## الطريقة ٣: سيناريو برمجي داخل الخدمة

**١. أنشئ مجلد المشروع:**
```
stress_service/projects/new_project/
├── __init__.py
└── checkout.py
```

**٢. اكتب السيناريو** باستعمال القلب المشترك `stress_service/common.py`. هذا هيكل جاهز:

```python
"""Stress test of new-project's checkout."""

import argparse
import asyncio
import time
from datetime import datetime

from ...common import (
    Stats, confirm_target, new_session, print_level, print_summary,
    run_levels, summarize, timed, write_reports,
)

STEPS = ["login", "cart", "pay"]
LABELS = {"login": "Login", "cart": "Add to cart", "pay": "Pay"}


async def user_flow(session, stats, api, idx):
    t0 = time.perf_counter()
    st, data = await timed(session, stats, "login", "POST", f"{api}/login",
                           json={"user": f"test{idx}", "password": "x"})
    if st != 200:
        return stats.fail(f"login → {st}")
    token = data["access"]
    h = {"Authorization": f"Bearer {token}"}
    st, _ = await timed(session, stats, "cart", "POST", f"{api}/cart", json={"item": 1}, headers=h)
    if st not in (200, 201):
        return stats.fail(f"cart → {st}")
    # ... أي منطق تحتاجه هنا (إعادة محاولة، اختيار، حساب) ...
    stats.succeed(t0)


async def run_level(n, api, args):
    stats = Stats()
    sem = asyncio.Semaphore(min(n, args.concurrency))

    async def worker(i):
        async with sem:
            await user_flow(session, stats, api, i)

    t0 = time.perf_counter()
    async with new_session(min(n, args.concurrency), args) as session:
        await asyncio.gather(*(worker(i) for i in range(n)))
    return summarize(n, min(n, args.concurrency), time.perf_counter() - t0, stats, key_order=STEPS)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", required=True)
    ap.add_argument("--levels", default="10,50,100")
    ap.add_argument("--find-limit", action="store_true")
    ap.add_argument("--start-users", type=int, default=10)
    ap.add_argument("--max-users", type=int, default=5000)
    ap.add_argument("--concurrency", type=int, default=500)
    ap.add_argument("--timeout", type=float, default=60)
    ap.add_argument("--insecure", action="store_true")
    ap.add_argument("--out-dir")
    ap.add_argument("--yes", action="store_true")
    args = ap.parse_args()
    levels = [int(x) for x in args.levels.split(",")]
    confirm_target(args.api, sum(levels), args.yes)

    async def run(n):
        print(f"\n▶ {n:,} users")
        r = await run_level(n, args.api, args)
        print_level(r, LABELS)
        return r

    results = asyncio.run(run_levels(run, levels, args))
    groups = [("New project — checkout", results)]
    print_summary(groups)
    write_reports(f"checkout_{datetime.now():%Y%m%d_%H%M%S}", "Stress test",
                  {"api": args.api}, groups, LABELS, out_dir=args.out_dir)
```

**٣. سجّله في الأمر** — في `stress_service/__main__.py` أضف إلى `SCENARIOS`:
```python
    "newproject-checkout": "stress_service.projects.new_project.checkout",
```

**٤. شغّله:**
```bash
./stress newproject-checkout --api https://staging.new-project.com/api --find-limit
```

### ما يعطيك `common.py`

| الدالة | عملها |
|---|---|
| `Stats()` | يجمع النتائج: أزمنة كل خطوة، الرموز، النجاح والفشل |
| `timed(session, stats, key, method, url, **kw)` | يرسل طلباً ويقيسه. يرجع `(status, json)`. الحالة `"timeout"` أو `"conn_error"` إذا لم يأتِ رد |
| `stats.succeed(t0)` / `stats.fail("سبب")` | نهاية رحلة مستخدم |
| `new_session(width, args, headers)` | جلسة HTTP بعدد الاتصالات المطلوب |
| `summarize(n, concurrency, seconds, stats, key_order)` | ملخص مستوى: النسب، الأزمنة، نقطة الانهيار، الرسم بالثواني |
| `run_levels(run, levels, args)` | ينفّذ `--levels` أو `--find-limit` تلقائياً |
| `print_level` / `print_summary` | الطباعة في الترمنال |
| `write_reports(name, title, meta, groups, labels, out_dir)` | التقارير الثلاثة (HTML، عربي، JSON) |
| `confirm_target(url, total, yes)` | يسأل قبل فحص سيرفر غير محلي |

ولتوليد ملفات الرفع: `from ...files import FilePool` ثم `FilePool().get({"type": "pdf", "size_mb": [5, 10]})`.

## البيانات التجريبية: من يجهّزها؟

**المشروع المفحوص، لا الخدمة.** الخدمة لا تعرف قاعدة بيانات أي مشروع.
النمط المقترح، وتستطيع تكراره في أي مشروع:

1. أمر داخل المشروع **ينشئ** بيانات اختبار معلَّمة (اسم يبدأ بـ `STRESS-TEST`) ويكتب ملف روابط/حسابات.
2. الخدمة **تقرأ** الملف وتفحص.
3. الأمر نفسه مع `--verify` **يتحقق** من سلامة البيانات بعد الضغط (لا تكرار، لا تجاوز سعة…).
4. والأمر مع `--cleanup` **يحذف** كل ما أنشأه، ولا يلمس غيره.
