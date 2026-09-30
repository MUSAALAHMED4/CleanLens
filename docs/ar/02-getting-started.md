# 02 — البدء

## المتطلبات

| المتطلب | السبب |
|---|---|
| **Git** موجود في `PATH` | كل تحليل يشغّل `git log` و`git diff` و`git cat-file`. |
| مجلد هو **مستودع Git فيه commit واحد على الأقل** | النسب مبني على الـ commits. بدونها يتوقف التحليل برسالة خطأ. |
| **VS Code ‏1.90 أو أحدث** (للإضافة) | محدد في `engines.vscode`. |
| **Node.js ‏20 أو أحدث** (لأداة سطر الأوامر) | محدد في `engines.node`. |
| مساحة عمل **موثوقة** (للإضافة) | الإضافة تشغّل أوامر Git، لذلك تتعطل في الوضع المقيّد (Restricted Mode). |

## الخيار أ — إضافة VS Code

### التثبيت

- من المتجر: ابحث عن **CleanLens** (المعرّف `cleanlens.cleanlens`)، أو
- من نسخة مبنية محلياً: شغّل `npm run package` ثم *Extensions ← … ← Install from VSIX*.

### التشغيل الأول

1. افتح مجلد المشروع (جذر المستودع) في VS Code.
2. شغّل **`CleanLens: Initialize Project`** من لوحة الأوامر (<kbd>Cmd/Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>).
   - تقترح CleanLens إعداداً مسبقاً بحسب الملفات في الجذر: `manage.py` ← Django؛ و`pyproject.toml` / `requirements.txt` / `setup.py` ← Python؛ وغير ذلك ← JavaScript.
   - اختر الإعداد، وراجع المعاينة، واضغط **Create**.
   - هذا يكتب الملف `.clean-code-tracker.json` في الجذر ويفتحه. لا يستبدل أبداً ملفاً موجوداً.
3. راجع القواعد (انظر [06 — مرجع القواعد](06-rules-reference.md)).
4. شغّل **`CleanLens: Run Analysis`** (أو زر ▶ في الشريط الجانبي لـ CleanLens). يظهر إشعار تقدّم يعرض كل مرحلة، ويمكنك إلغاؤه.
5. تُفتح **لوحة المعلومات** تلقائياً. وتمتلئ عروض *Dashboard* و*Developers* و*Violations* في الشريط الجانبي، وتظهر خطوط تحت كل مخالفة في المحرر.

> تخطي الخطوة 2 لا مشكلة فيه: بدون ملف إعدادات تستخدم CleanLens الإعداد المسبق `javascript` وتعرض تحذيراً.

### أثناء كتابة الكود

التنبيهات المباشرة مفعّلة افتراضياً: كل ملف JS/TS/Python مفتوح يُعاد فحصه بعد 400 ملّي ثانية من توقفك عن الكتابة، باستخدام القواعد التي تعمل على مستوى الملف. انظر [12 — إضافة VS Code](12-vscode-extension.md#inline-diagnostics).

## الخيار ب — أداة سطر الأوامر

### البناء والتشغيل من هذا المستودع

```bash
npm install
npm run build
node dist/cli.js /path/to/repo
```

### بعد تثبيتها كحزمة

```bash
cleanlens                       # تحليل المجلد الحالي
cleanlens ./my-project --violations
cleanlens --markdown > report.md
cleanlens --json > report.json
cleanlens --preset django --fail-on high
```

أداة سطر الأوامر تقرأ نفس الملف `.clean-code-tracker.json` الذي تقرؤه الإضافة. الخيار `--preset` يتجاهل هذا الملف ويستخدم إعداداً مسبقاً مدمجاً بدلاً منه. انظر [13 — أداة سطر الأوامر](13-cli.md) لكل الخيارات.

## قراءة تقريرك الأول

التقرير النصي يبدو هكذا (القيم للتوضيح فقط):

```text
Developers: 3
Analyzed files: 84
Analyzed commits: 500
Total violations: 212
Unattributed: 0

Alice
  Clean Code Score: 78/100
    duplication 88 · structure 70 · hygiene 82
  Analyzed Lines: 12,400
  Confidence: Highly reliable
  Contribution: 61%
  New Violations: 64
  Fixed Violations: 21
  ...
```

كيف تقرؤه:

- **Score** تقيس الجودة: كلما ارتفعت كان الكود أنظف. **Contribution** تقيس الحجم. اقرأهما منفصلتين.
- **الدرجات الفرعية** الثلاث تبيّن *أين* توجد المشاكل.
- **Confidence** تخبرك بحجم الكود الذي بُنيت عليه الدرجة. تعامل بحذر مع الدرجات *Insufficient* و*Provisional*.
- أعداد **Existing** و**Unattributed** للمعلومة فقط. لا تخفض الدرجة أبداً.
- المطورون تحت حد الترتيب يظهرون تحت **"Not ranked"**.

## الخطوات التالية

- تنبيهات كثيرة جداً أو قليلة جداً؟ ← [11 — دليل الضبط والتخصيص](11-customization-guide.md)
- تريد استخدامها كبوابة جودة في الـ CI؟ ← [13 — أداة سطر الأوامر](13-cli.md#ci-integration)
- تريد أن تعرف بالضبط كيف حُسب رقم ما؟ ← [08 — التقييم](08-scoring.md)
