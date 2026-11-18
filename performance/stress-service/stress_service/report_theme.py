"""The look shared by the English and Arabic HTML reports: the CleanLens identity of the test page
(same colour tokens, fonts and Font Awesome icons), the tool's name in the header, and two downloads
(PDF through the browser's print dialog, and the HTML file itself).

A report is one self-contained file: the fonts, the logo and the icons are embedded, so it keeps its
look when it is downloaded, mailed or opened without the test page running.
"""

import base64
import html
from functools import lru_cache
from pathlib import Path

from .fa_icons import fa

STATIC = Path(__file__).resolve().parent / "ui" / "static"

# the leading symbol of a capacity line (also printed in the terminal) becomes an icon in the report
LINE_ICONS = {"✅": ("circle-check", "ok"), "⚠️": ("triangle-exclamation", "warn"), "❌": ("circle-xmark", "bad"),
              "⛔": ("ban", "bad"), "🔎": ("magnifying-glass", "muted"), "📈": ("chart-line", "lens")}

TEXT = {
    "en": {"tool": "Stress test report", "pdf": "Download PDF", "html": "Download HTML", "theme": "Light or dark theme",
           "made": "Made with CleanLens · stress test", "levels": "Every level", "details": "Each level in detail"},
    "ar": {"tool": "تقرير فحص الضغط", "pdf": "تحميل PDF", "html": "تحميل HTML", "theme": "الوضع الفاتح أو الداكن",
           "made": "أُنشئ بأداة CleanLens · فحص الضغط", "levels": "كل المستويات", "details": "تفاصيل كل مستوى"},
}

FONTS = {
    "en": [("Alexandria", "100 900", "alexandria-latin"), ("IBM Plex Sans", "100 700", "plex-latin"),
           ("JetBrains Mono", "100 800", "jetbrains-mono-latin")],
    "ar": [("Alexandria", "100 900", "alexandria-arabic"), ("Alexandria", "100 900", "alexandria-latin"),
           ("IBM Plex Sans Arabic", "400", "plex-arabic-400"), ("IBM Plex Sans Arabic", "600 700", "plex-arabic-600"),
           ("IBM Plex Sans", "100 700", "plex-latin"), ("JetBrains Mono", "100 800", "jetbrains-mono-latin")],
}


@lru_cache(maxsize=None)
def _data_uri(path, kind):
    try:
        return f"data:{kind};base64," + base64.b64encode(Path(path).read_bytes()).decode()
    except OSError:
        return ""


def _font_faces(lang):
    out = []
    for family, weight, file in FONTS[lang]:
        uri = _data_uri(str(STATIC / "fonts" / f"{file}.woff2"), "font/woff2")
        if uri:
            out.append(f'@font-face{{font-family:"{family}";font-weight:{weight};font-display:swap;'
                       f'src:url({uri}) format("woff2")}}')
    return "\n".join(out)


def icon_line(text_html):
    """A capacity line: its leading emoji (kept for the terminal) shown as a Font Awesome icon."""
    for mark, (name, cls) in LINE_ICONS.items():
        if text_html.startswith(mark):
            return f"<li class=il>{fa(name, cls)}<span>{text_html[len(mark):].strip()}</span></li>"
    return f"<li class=il><span class=sp></span><span>{text_html}</span></li>"


def verdict_icon(cls):
    return fa({"ok": "circle-check", "warn": "triangle-exclamation", "bad": "circle-xmark"}.get(cls, "circle-info"), cls)


CSS = """
:root{--ink:#F5F7FB;--panel:#FFFFFF;--panel-2:#EEF2F9;--line:#D6DCE8;--line-strong:#B9C2D6;--fg:#0E1526;--muted:#556081;
--lens:#087A70;--lens-soft:#E3F1EF;--on-lens:#FFFFFF;--ok:#2F7A1F;--ok-soft:#E6F2E2;--warn:#8A5A00;--warn-soft:#F7EEDB;
--bad:#B42318;--bad-soft:#FBE7E5;--shadow:0 1px 2px #0E15260A,0 8px 24px #0E15260D;
--f-display:"Alexandria","IBM Plex Sans Arabic",system-ui,sans-serif;--f-body:"IBM Plex Sans","IBM Plex Sans Arabic",system-ui,"Segoe UI",sans-serif;
--f-mono:"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace;color-scheme:light}
:root[data-theme=dark]{--ink:#090D19;--panel:#111829;--panel-2:#161F36;--line:#26304D;--line-strong:#36436A;--fg:#E9EDF8;--muted:#939DBE;
--lens:#6FE3D6;--lens-soft:#12302E;--on-lens:#052523;--ok:#A6E48F;--ok-soft:#1A2B1A;--warn:#FFD166;--warn-soft:#2E2614;
--bad:#FF6B7D;--bad-soft:#33141B;--shadow:none;color-scheme:dark}
:root[lang=ar]{--f-body:"IBM Plex Sans Arabic","IBM Plex Sans",system-ui,"Segoe UI",Tahoma,sans-serif}
*{box-sizing:border-box}
body{margin:0;background:var(--ink);color:var(--fg);font:400 15px/1.65 var(--f-body);-webkit-font-smoothing:antialiased}
.fa{width:1em;height:1em;flex:none;vertical-align:-.125em}
.ok{color:var(--ok)}.warn{color:var(--warn)}.bad{color:var(--bad)}.muted{color:var(--muted)}.lens{color:var(--lens)}
.top{position:sticky;top:0;z-index:2;background:var(--panel);border-bottom:1px solid var(--line)}
.top-in,main{max-width:1120px;margin:auto;padding-inline:16px}
.top-in{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-block:12px}
.brand{display:flex;align-items:center;gap:10px}
.brand img{width:36px;height:36px;border-radius:10px}
.brand b{display:block;font:800 1.05rem/1.1 var(--f-display);direction:ltr}
.brand span{display:block;color:var(--muted);font-size:.78rem}
.acts{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.btn{display:inline-flex;align-items:center;gap:8px;min-height:36px;padding:6px 16px;border-radius:999px;border:1px solid var(--line);
background:var(--panel);color:var(--fg);font:600 .86rem var(--f-body);text-decoration:none;cursor:pointer}
.btn:hover{border-color:var(--lens);color:var(--lens)}
.btn.main{background:var(--lens);border-color:var(--lens);color:var(--on-lens)}
.btn.main:hover{background:var(--fg);border-color:var(--fg);color:var(--ink)}
.btn.icon{width:36px;padding:0;justify-content:center}
:root[data-theme=dark] .btn .moon,:root:not([data-theme=dark]) .btn .sun{display:none}
:focus-visible{outline:2px solid var(--lens);outline-offset:2px}
.hero{padding:40px 0 24px;text-align:center}
.eyebrow{display:inline-flex;align-items:center;gap:8px;padding:4px 12px;border-radius:999px;background:var(--lens-soft);color:var(--lens);font-weight:600;font-size:.8rem}
h1{font:800 clamp(1.7rem,4.5vw,2.4rem)/1.2 var(--f-display);margin:14px 0 0;letter-spacing:-.01em;text-wrap:balance}
:root[lang=ar] h1{letter-spacing:0}
.chips{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:18px auto 0;max-width:920px}
.chip{display:inline-flex;gap:6px;align-items:baseline;max-width:100%;padding:4px 12px;border:1px solid var(--line);border-radius:999px;background:var(--panel);font-size:.8rem;color:var(--muted)}
.chip code{font:500 .76rem var(--f-mono);color:var(--fg);overflow-wrap:anywhere;direction:ltr;unicode-bidi:isolate}
section{background:var(--panel);border:1px solid var(--line);border-radius:20px;box-shadow:var(--shadow);padding:20px;margin-bottom:20px}
h2{font:700 1.1rem/1.4 var(--f-display);margin:0 0 16px;overflow-wrap:anywhere;direction:ltr;unicode-bidi:plaintext;text-align:start}
h3,h4{font:700 .98rem var(--f-display);margin:20px 0 10px}
.ready{display:flex;gap:14px;align-items:flex-start;border:2px solid var(--line);border-radius:16px;padding:16px 18px;margin-bottom:16px}
.ready>.fa{width:28px;height:28px;margin-top:2px}
.ready.ok{border-color:var(--ok);background:var(--ok-soft)}.ready.warn{border-color:var(--warn);background:var(--warn-soft)}.ready.bad{border-color:var(--bad);background:var(--bad-soft)}
.ready .rt{font:800 1.4rem/1.25 var(--f-display)}.ready.ok .rt{color:var(--ok)}.ready.warn .rt{color:var(--warn)}.ready.bad .rt{color:var(--bad)}
.ready .rm{color:var(--muted);margin-top:4px;font-size:.88rem}.ready p,.ready ul{margin:8px 0 0}.ready ul{padding-inline-start:18px}
.cap{background:var(--panel-2);border-radius:16px;padding:16px;margin-bottom:16px}
.cap h3{margin:0 0 12px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
.tile{display:flex;gap:12px;align-items:flex-start;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.tile .ti{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:var(--panel-2);color:var(--muted);flex:none}
.tile.ok .ti{background:var(--ok-soft);color:var(--ok)}.tile.bad .ti{background:var(--bad-soft);color:var(--bad)}.tile.lens .ti{background:var(--lens-soft);color:var(--lens)}
.tl{color:var(--muted);font-size:.8rem}.tv{font:800 1.35rem/1.2 var(--f-display);font-variant-numeric:tabular-nums}
.tile.ok .tv{color:var(--ok)}.tile.bad .tv{color:var(--bad)}
.lines{list-style:none;margin:14px 0 0;padding:0;display:grid;gap:8px}
.il{display:flex;gap:10px;align-items:flex-start}.il>.fa{margin-top:.3em}.il .sp{width:1em;flex:none}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:14px}
table{border-collapse:collapse;width:100%}
th,td{padding:10px 12px;border-bottom:1px solid var(--line);text-align:start;white-space:nowrap}
tr:last-child td{border-bottom:0}
th{background:var(--panel-2);color:var(--muted);font-weight:600;font-size:.78rem}
.num{font-variant-numeric:tabular-nums}
td.ep{white-space:normal;overflow-wrap:anywhere;min-width:240px}
.bar{display:inline-block;height:8px;border-radius:4px;background:var(--lens)}
.tag{display:inline-flex;align-items:center;gap:6px;padding:2px 10px;border-radius:999px;font-weight:600;font-size:.78rem}
.tag.pass{background:var(--ok-soft);color:var(--ok)}.tag.warn{background:var(--warn-soft);color:var(--warn)}.tag.fail{background:var(--bad-soft);color:var(--bad)}
details{margin-top:10px;border:1px solid var(--line);border-radius:14px;padding:10px 14px}
summary{cursor:pointer;font-weight:600;color:var(--lens)}
details[open] summary{margin-bottom:10px}
.brk,.okline{display:flex;gap:8px;align-items:flex-start;margin:8px 0}.brk{color:var(--bad)}.okline{color:var(--ok)}
.brk .fa,.okline .fa{margin-top:.3em}
.legend{color:var(--muted);font-size:.8rem;margin:2px 0 8px}
.sw{display:inline-block;width:10px;height:10px;border-radius:2px;margin-inline:10px 4px;vertical-align:middle}
code{font:.8em var(--f-mono)}
.rule{color:var(--muted);font-size:.84rem;max-width:90ch}
footer{border-top:1px solid var(--line);background:var(--panel);margin-top:32px}
footer .top-in{color:var(--muted);font-size:.82rem}
@media print{.acts{display:none}.top{position:static}section{box-shadow:none;break-inside:avoid-page}body{background:#fff}}
"""

SCRIPT = """
<script>
(function(){
  var root=document.documentElement;
  try{var s=localStorage.getItem("cleanlens-report-theme");if(s)root.dataset.theme=s;}catch(e){}
  document.getElementById("theme").onclick=function(){
    root.dataset.theme=root.dataset.theme==="dark"?"light":"dark";
    try{localStorage.setItem("cleanlens-report-theme",root.dataset.theme);}catch(e){}
  };
  // print every level open, in the light theme; the browser's print dialog saves it as a PDF
  var before=null;
  window.addEventListener("beforeprint",function(){before=root.dataset.theme;root.dataset.theme="light";
    document.querySelectorAll("details").forEach(function(d){d.dataset.was=d.open;d.open=true;});});
  window.addEventListener("afterprint",function(){root.dataset.theme=before||"light";
    document.querySelectorAll("details").forEach(function(d){d.open=d.dataset.was==="true";});});
  document.getElementById("pdf").onclick=function(){window.print();};
  // the file itself: everything it needs is inside it
  document.getElementById("save").onclick=function(){
    var name=(location.pathname.split("/").pop()||"cleanlens-stress-report.html").split("?")[0];
    var doc="<!doctype html>\\n"+root.outerHTML;
    var a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([doc],{type:"text/html"}));
    a.download=name.endsWith(".html")?name:name+".html";
    document.body.appendChild(a);a.click();a.remove();
  };
})();
</script>"""


def page(lang, title, chips, body, rule):
    """The whole report: header with the tool's name and downloads, a title, the run's facts, the sections."""
    esc = html.escape
    t = TEXT[lang]
    logo = _data_uri(str(STATIC / "logo.png"), "image/png")
    dir_ = "rtl" if lang == "ar" else "ltr"
    chip_html = "".join(f"<span class=chip>{esc(k)} <code>{esc(str(v))}</code></span>" for k, v in chips)
    return f"""<!doctype html>
<html lang={lang} dir={dir_} data-theme=light translate=no><head><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><meta name=google content=notranslate>
<title>{esc(title)} · CleanLens</title><link rel=icon href="{logo}">
<style>{_font_faces(lang)}{CSS}</style></head>
<body>
<header class=top><div class=top-in>
  <div class=brand><img src="{logo}" alt=""><div><b>CleanLens</b><span>{t['tool']}</span></div></div>
  <div class=acts>
    <button type=button class="btn icon" id=theme aria-label="{t['theme']}" title="{t['theme']}">{fa('moon', 'moon')}{fa('sun', 'sun')}</button>
    <button type=button class=btn id=save>{fa('download')}{t['html']}</button>
    <button type=button class="btn main" id=pdf>{fa('file-pdf')}{t['pdf']}</button>
  </div>
</div></header>
<main>
  <div class=hero><span class=eyebrow>{fa('gauge-high')}{t['tool']}</span><h1>{esc(title)}</h1><div class=chips>{chip_html}</div></div>
  {body}
  <p class=rule>{rule}</p>
</main>
<footer><div class=top-in><span>{t['made']}</span></div></footer>
{SCRIPT}
</body></html>"""
