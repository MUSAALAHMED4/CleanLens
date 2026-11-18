#!/usr/bin/env python
"""Arabic HTML report of a stress-test run, from the .json that common.write_reports wrote.

    ./stress report-ar reports/url_20260101_120000.json   # -> url_20260101_120000_ar.html

Every scenario writes it on its own after each run.
"""

import html
import json
import sys
from pathlib import Path

from .common import BREAK_ERROR_RATE, login_rejected, verdict
from .fa_icons import fa
from .report_theme import icon_line, page, verdict_icon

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
    "conn_error": "السيرفر رفض اتصالات جديدة: امتلأت قائمة انتظار الاتصالات (عدد العمّال غير كافٍ)",
    "timeout": "انتهت مهلة الطلبات: السيرفر كان مشغولاً جداً ولم يردّ في الوقت",
    "429": "حدّ الطلبات (throttle) رفض الطلبات الزائدة",
    "500": "خطأ داخلي في السيرفر (500): راجع سجل الباك إند (مثل database is locked)",
    "502": "الـ nginx لم يجد سيرفر تطبيق متاحاً (502)",
    "503": "السيرفر محمّل فوق طاقته (503)",
    "504": "الـ nginx انتظر سيرفر التطبيق طويلاً (504)",
}
TITLE_AR = {
    "Page stress test": "فحص ضغط الصفحات",
    "Link stress test": "فحص ضغط الروابط",
    "Stress test": "فحص الضغط",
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
           "uploaded_gb": "إجمالي ما رُفع (غيغا)", "stopped": "توقف بسبب",
           "target_users": "العدد المتوقع في الذروة", "sustained_s": "مدة الضغط المستمر (ث)"}


def n(v):
    return f"{v:,}" if isinstance(v, (int, float)) else str(v)


def sec(ms):
    return f"{ms / 1000:.1f} ث"


def group_name(name):
    for prefix, ar in GROUP_AR.items():
        if name.startswith(prefix):
            return ar
    return name.replace(" — all send ", ": الجميع يرسل ").replace(" together", " في نفس اللحظة")


def is_burst(name):
    return name.startswith("Simultaneous") or "together" in name


def capacity_lines(cap, results, burst):
    unit = "إرسال متزامن" if burst else "مستخدم نشط"
    lines = []
    refused = next((r for r in results if login_rejected(r)), None)
    if refused:
        lines.append(f"⛔ تسجيل الدخول مرفوض: عند <b>{n(refused['users'])} {unit}</b> ردّ السيرفر بـ 401 / 403. "
                     "هذه الأخطاء سببها توكن أو كوكي مرفوض، لا انهيار السيرفر؛ لم تُقَس قدرته."
                     + (f" ردّ السيرفر: «<span dir=auto>{html.escape(refused['refusal']['message'])}</span>»."
                        if (refused.get("refusal") or {}).get("message") else ""))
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
        lines.append(f"⛔ نقطة الانهيار: عند <b>{n(b['level'])} {unit}</b>: بدأت الأخطاء بعد {b['at_s']} ث، "
                     f"و{n(b['in_flight'])} طلب قيد التنفيذ، وفشل {b['error_rate_that_second']}% من الردود في تلك الثانية.")
        lines.append(f"🔎 السبب: {CAUSE_AR.get(str(b['cause']), str(b['cause']))}.")
    else:
        lines.append("✅ لم ينهَر في أي مستوى مُختبَر: الحد أعلى من أعلى مستوى.")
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


READY_AR = {
    "auth": ("لم يُقَس: السيرفر رفض تسجيل الدخول", "bad",
             "ردّ السيرفر بـ 401 / 403: التوكن أو الكوكي مرفوض، فالضغط لم يصل إلى عمل الموقع الحقيقي ولم تُقَس قدرته."),
    "ready": ("جاهز للنشر", "ok", "تحمّل الموقع العدد المتوقع بهامش أمان مريح (1.5 ضعف أو أكثر)."),
    "ready_tight": ("جاهز، لكن بهامش صغير", "warn",
                    "تحمّل العدد المتوقع، لكن لم يُثبت أنه يتحمّل 1.5 ضعفه: أي زيادة في الزوار قد توقفه."),
    "risky": ("فيه خطر: يعمل لكنه يبطؤ أو يفشل", "warn",
              "عند العدد المتوقع يعمل ببطء أو بأخطاء، أو يسوء أداؤه كلما استمر الضغط."),
    "not_ready": ("غير جاهز للنشر", "bad", "فشل عند العدد المتوقع أو قبله."),
    "untested": ("لم يُفحص عند العدد المتوقع", "warn", "لم يصل أي مستوى إلى العدد المتوقع، فلا حكم."),
}
CONFIDENCE_AR = {"high": "عالية (ضغط مستمر دقيقة أو أكثر)", "medium": "متوسطة (ضغط مستمر أقل من دقيقة)",
                 "low": "منخفضة (دفعات قصيرة فقط: استمر بالضغط دقيقة على الأقل قبل القرار)"}


def readiness_box(rd):
    if not rd:
        return ""
    title, cls, why = READY_AR.get(rd["status"], (rd["status"], "", ""))
    healthy = n(rd["max_healthy_users"]) if rd.get("max_healthy_users") else "-"
    return (f"<div class='ready {cls}'>{verdict_icon(cls)}<div><div class=rt>{title}</div>"
            f"<div class=rm>العدد المتوقع في الذروة: <b>{n(rd['target'])}</b> مستخدم · سليم حتى: <b>{healthy}</b> · "
            f"الثقة: <b>{CONFIDENCE_AR.get(rd['confidence'], rd['confidence'])}</b></div><p>{why}</p></div></div>")


def build(data):
    esc = html.escape
    labels = {**STEP_AR, **{k: v for k, v in (data.get("labels") or {}).items() if k not in STEP_AR}}
    title = TITLE_AR.get(data.get("title"), data.get("title") or "فحص الضغط")
    sections = []
    for g in data["groups"]:
        results, cap = g["results"], g["capacity"]
        burst = is_burst(g["name"])
        who = "إرسال متزامن" if burst else "مستخدمون نشطون"
        b = cap["break"]

        def tile(icon, label, value, cls=""):
            return (f"<div class='tile {cls}'><span class=ti>{fa(icon)}</span><div><div class=tl>{label}</div>"
                    f"<div class=tv>{value}</div></div></div>")

        tiles = (tile("users", "أقصى حمل سليم", n(cap["max_stable_users"]) if cap["max_stable_users"] else "-",
                      "ok" if cap["max_stable_users"] else "")
                 + tile("gauge-high", "أعلى حمل مقبول (بطيء)", n(cap["max_degraded_users"]) if cap["max_degraded_users"] else "-")
                 + tile("ban" if b else "shield-halved", "توقف عند", n(b["level"]) if b else "لم يتوقف", "bad" if b else "ok")
                 + tile("bolt", "أعلى معدل", f"{n(cap['peak_ok_rps'])} طلب/ث", "lens"))
        lines = "".join(icon_line(l) for l in capacity_lines(cap, results, burst))
        usage = any(r.get("server_usage") for r in results)

        def usage_cells(r):
            if not usage:
                return ""
            u = r.get("server_usage") or {}
            cpu = f"{u['app_cpu']:.0f}%" if "app_cpu" in u else "-"
            mem = f"{n(u['app_mem_mb'])} م.ب" + (f" ({u['app_mem_pct']:.0f}%)" if "app_mem_pct" in u else "") \
                if "app_mem_mb" in u else "-"
            db = f"{u['db_cpu']:.0f}%" if "db_cpu" in u else "-"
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
            line = (f"<p class=brk>{fa('ban')}<span>انهار بعد {brk['at_s']} ث، و{n(brk['in_flight'])} طلب قيد التنفيذ. "
                    f"السبب: {CAUSE_AR.get(str(brk['cause']), str(brk['cause']))}</span></p>" if brk
                    else f"<p class=okline>{fa('circle-check')}<span>لا أخطاء من السيرفر في هذا المستوى</span></p>")
            details.append(
                f"<details><summary>{n(r['users'])} مستخدم · {VERDICT_AR[verdict(r)]}</summary>{line}{chart(r.get('timeline'), brk)}"
                f"<div class=scroll><table><thead><tr><th>العملية</th><th class=num>عدد</th><th class=num>p50 (مللي ث)</th>"
                f"<th class=num>p95</th><th class=num>أقصى</th><th>رموز HTTP</th></tr></thead><tbody>{drows}</tbody></table></div>"
                f"<h4>الأخطاء</h4><ul>{errs}</ul></details>")
        sections.append(
            f"<section><h2>{esc(group_name(g['name']))}</h2>{readiness_box((data['meta'].get('readiness') or {}).get(g['name']))}<div class=cap><h3>السعة: إلى أين وصل وأين توقف</h3><div class=tiles>{tiles}</div><ul class=lines>{lines}</ul></div>"
            f"<div class=scroll><table><thead><tr><th class=num>{who}</th><th class=num>نجاح</th><th class=num>فشل</th>"
            f"<th class=num>طلب/ث</th><th class=num>أعلى ناجح/ث</th><th class=num>الزمن p50</th><th class=num>الزمن p95</th>"
            f"<th class=num>المدة</th>{usage_head}<th>الحكم</th></tr></thead><tbody>{rows}</tbody></table></div><h3>تفاصيل كل مستوى</h3>{''.join(details)}</section>")
    yes_no = {True: "نعم", False: "لا"}
    chips = [(META_AR.get(k, k), yes_no.get(v, v) if isinstance(v, bool) else v)
             for k, v in data["meta"].items() if k != "readiness"]
    rule = (f"سليم = نجاح ≥ 99% وزمن الرحلة p95 أقل من 2 ث · يعمل ببطء = ≥ 95% وأقل من 5 ث · غير ذلك فشل. "
            f"يُعتبر المستوى «منهاراً» من أول ثانية تكون فيها {int(BREAK_ERROR_RATE * 100)}% أو أكثر من الردود أخطاء سيرفر. "
            "النتائج تخص البيئة التي جرى عليها الاختبار؛ السيرفر الحقيقي بقاعدة بيانات وعمّال أكثر يتحمل عادة أكثر.")
    return page("ar", title, chips, "".join(sections), rule)


def write_ar(json_path):
    json_path = Path(json_path).expanduser()
    out = json_path.with_name(json_path.stem + "_ar.html")
    out.write_text(build(json.loads(json_path.read_text(encoding="utf-8"))), encoding="utf-8")
    return out


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: report_ar.py <report.json>")
    print(f"التقرير العربي: {write_ar(sys.argv[1])}")
