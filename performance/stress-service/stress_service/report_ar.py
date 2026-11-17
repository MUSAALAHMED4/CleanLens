#!/usr/bin/env python
"""Arabic HTML report of a stress-test run, from the .json that common.write_reports wrote.

    ./stress report-ar reports/url_20260101_120000.json   # -> url_20260101_120000_ar.html

Every scenario writes it on its own after each run.
"""

import html
import json
import sys
from pathlib import Path

from .common import BREAK_ERROR_RATE, verdict

GROUP_AR = {
    "Simultaneous submissions": "الإرسال المتزامن (الجميع يضغط «إرسال» في نفس اللحظة)",
}
STEP_AR = {
    "page": "فتح الصفحة (HTML)",
    "open": "فتح الرابط",
    "submit": "إرسال النموذج",
}
VERDICT_AR = {"PASS": "سليم", "WARN": "يعمل ببطء", "FAIL": "فشل"}
CAUSE_AR = {
    "conn_error": "السيرفر رفض اتصالات جديدة — امتلأت قائمة انتظار الاتصالات (عدد العمّال غير كافٍ)",
    "timeout": "انتهت مهلة الطلبات — السيرفر كان مشغولاً جداً ولم يردّ في الوقت",
    "429": "حدّ الطلبات (throttle) رفض الطلبات الزائدة",
    "500": "خطأ داخلي في السيرفر (500) — راجع سجل الباك إند (مثل database is locked)",
    "502": "الـ nginx لم يجد سيرفر تطبيق متاحاً (502)",
    "503": "السيرفر محمّل فوق طاقته (503)",
    "504": "الـ nginx انتظر سيرفر التطبيق طويلاً (504)",
}
TITLE_AR = {
    "Page stress test": "تقرير فحص الضغط — الصفحات",
    "Link stress test": "تقرير فحص الضغط — الروابط",
    "Stress test": "تقرير فحص الضغط",
}
META_AR = {
    "server": "مواصفات السيرفر", "server_peak_app_cpu": "أقصى استهلاك للمعالج (%)",
    "server_peak_app_mem_mb": "أقصى ذاكرة (م.ب)", "server_peak_app_mem_pct": "أقصى ذاكرة (% من الحد)",
    "server_peak_db_cpu": "أقصى معالج لقاعدة البيانات (%)", "server_peak_db_mem_mb": "أقصى ذاكرة لقاعدة البيانات (م.ب)",
    "target": "الهدف", "steps": "عدد الخطوات", "rows": "صفوف البيانات", "writes": "طلبات الكتابة",
    "upload_mb_per_user": "رفع كل مستخدم (ميغا)","started": "وقت البدء", "api": "الخادم", "mode": "الوضع", "links": "روابط الاختبار",
           "photo_kb": "حجم الصورة (KB)",
           "files_per_submit": "ملفات في كل إرسال", "upload_kb_per_submit": "حجم كل إرسال (KB)",
           "upload_mb_per_submit": "حجم كل إرسال (ميغا)", "file_mb": "حجم كل ملف (ميغا)",
           "uploaded_gb": "إجمالي ما رُفع (غيغا)", "stopped": "توقف بسبب"}


def n(v):
    return f"{v:,}" if isinstance(v, (int, float)) else str(v)


def sec(ms):
    return f"{ms / 1000:.1f} ث"


def group_name(name):
    for prefix, ar in GROUP_AR.items():
        if name.startswith(prefix):
            return ar
    return name.replace(" — all send ", " — الجميع يرسل ").replace(" together", " في نفس اللحظة")


def is_burst(name):
    return name.startswith("Simultaneous") or "together" in name


def capacity_lines(cap, results, burst):
    unit = "إرسال متزامن" if burst else "مستخدم نشط"
    lines = []
    if cap["max_stable_users"]:
        lines.append(f"✅ أقصى حمل سليم: <b>{n(cap['max_stable_users'])} {unit}</b> (نجاح ≥ 99% وزمن p95 أقل من 2 ثانية).")
    elif cap["max_degraded_users"]:
        lines.append(f"⚠️ لا يوجد مستوى سليم تماماً؛ أعلى حمل مقبول لكن بطيء: <b>{n(cap['max_degraded_users'])} {unit}</b>.")
    else:
        lines.append(f"❌ لم يتحمل حتى أقل مستوى ({n(results[0]['users'])}).")
    if cap["max_stable_users"] and cap["max_degraded_users"] and cap["max_degraded_users"] > cap["max_stable_users"]:
        lines.append(f"⚠️ حتى {n(cap['max_degraded_users'])} ما زال يعمل، لكن ببطء أو مع أخطاء قليلة.")
    b = cap["break"]
    if b and b.get("cause") == "slow":
        lines.append(f"⛔ توقف عند <b>{n(b['level'])} {unit}</b>: لا أخطاء من السيرفر، لكن الاستجابة أصبحت بطيئة جداً "
                     f"(p95 = {sec(b['p95_ms'])}، نجاح {b['success_rate']}%).")
    elif b and b.get("cause") == "errors":
        lines.append(f"⛔ توقف عند <b>{n(b['level'])} {unit}</b>: نجح {b['success_rate']}% فقط. أكثر خطأ: {html.escape(str(b['reason']))}.")
    elif b:
        lines.append(f"⛔ نقطة الانهيار: عند <b>{n(b['level'])} {unit}</b> — بدأت الأخطاء بعد {b['at_s']} ث، "
                     f"و{n(b['in_flight'])} طلب قيد التنفيذ، وفشل {b['error_rate_that_second']}% من الردود في تلك الثانية.")
        lines.append(f"🔎 السبب: {CAUSE_AR.get(str(b['cause']), str(b['cause']))}.")
    else:
        lines.append("✅ لم ينهَر في أي مستوى مُختبَر — الحد أعلى من أعلى مستوى.")
    if cap["peak_ok_rps"]:
        lines.append(f"📈 أعلى معدل: <b>{n(cap['peak_ok_rps'])} طلب ناجح/ث</b> ≈ {n(cap['peak_users_per_s'])} مستخدم يُنهي كل ثانية "
                     f"(≈ {n(int(cap['peak_users_per_s'] * 60))} في الدقيقة إذا توزّع الدخول).")
    return lines


def chart(tl, brk):
    if not tl:
        return ""
    w, h, pad = 720, 150, 24
    peak = max(max(b["ok"] + b["err"] for b in tl), 1)
    bw = (w - pad) / len(tl)
    bars = []
    for i, b in enumerate(tl):
        x = pad + i * bw
        ok_h = (h - 20) * b["ok"] / peak
        err_h = (h - 20) * b["err"] / peak
        tip = f"الثانية {b['s']}: {b['ok']} ناجح، {b['err']} فاشل، p95 {b['p95_ms']} مللي ث"
        bars.append(
            f"<g><title>{html.escape(tip)}</title>"
            f"<rect x='{x:.1f}' y='{h - ok_h:.1f}' width='{max(bw - 1, 1):.1f}' height='{ok_h:.1f}' fill='var(--ok)'/>"
            f"<rect x='{x:.1f}' y='{h - ok_h - err_h:.1f}' width='{max(bw - 1, 1):.1f}' height='{err_h:.1f}' fill='var(--bad)'/></g>")
    mark = ""
    if brk:
        x = pad + brk["at_s"] * bw
        mark = f"<line x1='{x:.1f}' x2='{x:.1f}' y1='12' y2='{h}' stroke='var(--fg)' stroke-dasharray='4 3'/>"
    return (f"<svg dir=ltr viewBox='0 0 {w} {h + 16}' width='100%' role='img' aria-label='الردود في كل ثانية'>"
            f"<text x='0' y='12' font-size='10' fill='var(--muted)'>{peak}/ث</text>"
            f"<line x1='{pad}' x2='{w}' y1='{h}' y2='{h}' stroke='var(--line)'/>{''.join(bars)}{mark}</svg>"
            "<div class=legend><span class=sw style='background:var(--ok)'></span>ردود ناجحة/ث "
            "<span class=sw style='background:var(--bad)'></span>أخطاء السيرفر/ث (5xx، 429، رفض اتصال، انتهاء مهلة)</div>")


def build(data):
    esc = html.escape
    labels = {**STEP_AR, **{k: v for k, v in (data.get("labels") or {}).items() if k not in STEP_AR}}
    title = TITLE_AR.get(data.get("title"), data.get("title") or "تقرير فحص الضغط")
    sections = []
    for g in data["groups"]:
        results, cap = g["results"], g["capacity"]
        burst = is_burst(g["name"])
        who = "إرسال متزامن" if burst else "مستخدمون نشطون"
        b = cap["break"]

        def tile(label, value, cls=""):
            return f"<div class='tile {cls}'><div class=tl>{label}</div><div class=tv>{value}</div></div>"

        tiles = (tile("أقصى حمل سليم", n(cap["max_stable_users"]) if cap["max_stable_users"] else "—", "ok")
                 + tile("أعلى حمل مقبول (بطيء)", n(cap["max_degraded_users"]) if cap["max_degraded_users"] else "—")
                 + tile("توقف عند", n(b["level"]) if b else "لم يتوقف", "bad" if b else "ok")
                 + tile("أعلى معدل", f"{n(cap['peak_ok_rps'])} طلب/ث"))
        lines = "".join(f"<li>{l}</li>" for l in capacity_lines(cap, results, burst))
        usage = any(r.get("server_usage") for r in results)

        def usage_cells(r):
            if not usage:
                return ""
            u = r.get("server_usage") or {}
            cpu = f"{u['app_cpu']:.0f}%" if "app_cpu" in u else "—"
            mem = f"{n(u['app_mem_mb'])} م.ب" + (f" ({u['app_mem_pct']:.0f}%)" if "app_mem_pct" in u else "") \
                if "app_mem_mb" in u else "—"
            db = f"{u['db_cpu']:.0f}%" if "db_cpu" in u else "—"
            return f"<td class=num>{cpu}</td><td class=num>{mem}</td><td class=num>{db}</td>"

        rows = "".join(
            f"<tr><td class=num>{n(r['users'])}</td><td class=num>{r['success_rate']}%</td><td class=num>{n(r['failed'])}</td>"
            f"<td class=num>{r['rps']}</td><td class=num>{r['peak_ok_rps']}</td><td class=num>{sec(r['flow_p50_ms'])}</td>"
            f"<td class=num>{sec(r['flow_p95_ms'])}</td><td class=num>{r['duration_s']} ث</td>"
            f"{usage_cells(r)}<td><span class='tag {verdict(r).lower()}'>{VERDICT_AR[verdict(r)]}</span></td></tr>"
            for r in results)
        usage_head = ("<th class=num>معالج السيرفر (أقصى)</th><th class=num>ذاكرة السيرفر (أقصى)</th>"
                      "<th class=num>معالج قاعدة البيانات</th>") if usage else ""
        details = []
        for r in results:
            drows = "".join(
                f"<tr><td dir=auto>{esc(labels.get(k, k))}</td><td class=num>{s['requests']}</td><td class=num>{s['p50_ms']}</td>"
                f"<td class=num>{s['p95_ms']}</td><td class=num>{s['max_ms']}</td><td dir=ltr><code>{esc(json.dumps(s['status']))}</code></td></tr>"
                for k, s in r["detail"].items())
            errs = "".join(f"<li><b>{c}</b> × <span dir=ltr>{esc(m)}</span></li>" for m, c in r["errors"].items()) or "<li>لا يوجد</li>"
            brk = r.get("break")
            line = (f"<p class=brk>⛔ انهار بعد {brk['at_s']} ث — {n(brk['in_flight'])} طلب قيد التنفيذ. "
                    f"السبب: {CAUSE_AR.get(str(brk['cause']), str(brk['cause']))}</p>" if brk
                    else "<p class=okline>✅ لا أخطاء من السيرفر في هذا المستوى</p>")
            details.append(
                f"<details><summary>{n(r['users'])} — {VERDICT_AR[verdict(r)]}</summary>{line}{chart(r.get('timeline'), brk)}"
                f"<div class=scroll><table><thead><tr><th>العملية</th><th class=num>عدد</th><th class=num>p50 (مللي ث)</th>"
                f"<th class=num>p95</th><th class=num>أقصى</th><th>رموز HTTP</th></tr></thead><tbody>{drows}</tbody></table></div>"
                f"<h4>الأخطاء</h4><ul>{errs}</ul></details>")
        sections.append(
            f"<section><h2>{esc(group_name(g['name']))}</h2><div class=cap><div class=tiles>{tiles}</div><ul>{lines}</ul></div>"
            f"<div class=scroll><table><thead><tr><th class=num>{who}</th><th class=num>نجاح</th><th class=num>فشل</th>"
            f"<th class=num>طلب/ث</th><th class=num>أعلى ناجح/ث</th><th class=num>الزمن p50</th><th class=num>الزمن p95</th>"
            f"<th class=num>المدة</th>{usage_head}<th>الحكم</th></tr></thead><tbody>{rows}</tbody></table></div>{''.join(details)}</section>")
    meta = " · ".join(f"{META_AR.get(k, k)}: <code dir=ltr>{esc(str(v))}</code>" for k, v in data["meta"].items())
    return f"""<!doctype html><html lang=ar dir=rtl><head><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><title>تقرير فحص الضغط</title><style>
:root{{--bg:#f7f7f5;--fg:#1d1d1b;--muted:#6b6b66;--card:#fff;--line:#e3e3de;--ok:#1f8a4c;--warn:#b7791f;--bad:#c53030;--soft:#f1f1ec;--accent:#2f6fdb}}
@media (prefers-color-scheme:dark){{:root{{--bg:#161615;--fg:#ecece8;--muted:#9a9a94;--card:#1f1f1d;--line:#33332f;--ok:#4cc38a;--warn:#e0a84a;--bad:#f06a6a;--soft:#262623;--accent:#6d9cf0}}}}
body{{background:var(--bg);color:var(--fg);font:15px/1.7 "Segoe UI",Tahoma,system-ui,sans-serif;margin:0;padding:24px 16px}}
main{{max-width:1150px;margin:auto}}h1{{margin:0 0 6px}}h2{{margin:0 0 12px;font-size:18px}}.meta{{color:var(--muted);margin-bottom:20px}}
section{{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin-bottom:18px}}
.scroll{{overflow-x:auto}}table{{border-collapse:collapse;width:100%}}th,td{{padding:7px 9px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}}
th{{color:var(--muted);font-weight:600;font-size:13px}}.num{{font-variant-numeric:tabular-nums}}
.tag{{font-weight:700;font-size:13px}}.pass{{color:var(--ok)}}.warn{{color:var(--warn)}}.fail{{color:var(--bad)}}
.cap{{background:var(--soft);border-radius:10px;padding:12px 16px;margin-bottom:14px}}.cap ul{{margin:10px 0 0;padding-inline-start:18px}}
.tiles{{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}}
.tile{{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 12px}}.tl{{color:var(--muted);font-size:13px}}
.tv{{font-size:22px;font-weight:700}}.tile.ok .tv{{color:var(--ok)}}.tile.bad .tv{{color:var(--bad)}}
.brk{{color:var(--bad)}}.okline{{color:var(--ok)}}.legend{{color:var(--muted);font-size:13px;margin:2px 0 8px}}
.sw{{display:inline-block;width:10px;height:10px;border-radius:2px;margin:0 10px 0 4px;vertical-align:middle}}
details{{margin-top:10px}}summary{{cursor:pointer;color:var(--accent)}}code{{font-size:12px}}</style></head>
<body><main><h1>{esc(title)}</h1><div class=meta>{meta}</div>{''.join(sections)}
<p class=meta>سليم = نجاح ≥ 99% وزمن الرحلة p95 أقل من 2 ث · يعمل ببطء = ≥ 95% وأقل من 5 ث · غير ذلك فشل.
يُعتبر المستوى «منهاراً» من أول ثانية تكون فيها {int(BREAK_ERROR_RATE * 100)}% أو أكثر من الردود أخطاء سيرفر.
النتائج تخص البيئة التي جرى عليها الاختبار؛ السيرفر الحقيقي بقاعدة بيانات وعمّال أكثر يتحمل عادة أكثر.</p></main></body></html>"""


def write_ar(json_path):
    json_path = Path(json_path).expanduser()
    out = json_path.with_name(json_path.stem + "_ar.html")
    out.write_text(build(json.loads(json_path.read_text(encoding="utf-8"))), encoding="utf-8")
    return out


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: report_ar.py <report.json>")
    print(f"التقرير العربي: {write_ar(sys.argv[1])}")
