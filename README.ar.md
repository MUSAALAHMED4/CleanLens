<div dir="rtl">

# CleanLens

[English](README.md) · **العربية**

**تحليل Clean Code عادل ومحلّي لمستودع Git.** يعيد CleanLens تشغيل تاريخ الـ commits
— مقارنًا كل ملف *قبل وبعد* كل commit — فتُحسب كل مخالفة على المطوّر الذي **أدخلها
فعليًا**، لا على آخر مَن عدّل الملف. لكل مطوّر درجة جودة مبنية على كثافة المخالفات
التي أدخلها لكل 1000 سطر كتبها، مع Bayesian shrinkage حتى لا تُخدَع بعيّنة صغيرة.
**الجودة وحجم المساهمة يُعرَضان منفصلين دائمًا.**

- **يعمل على جهازك بالكامل** — لا كود ولا بيانات مطوّرين تغادره، ولا تسجيل دخول.
- **لوحة تفاعلية** + **تشخيص داخل المحرّر** أثناء الكتابة.
- **أداة `cleanlens` CLI** بنفس التقرير لتقارير الفريق وCI وخطافات ما قبل الـ commit.
- توثيق بالإنجليزية والعربية.

![لوحة CleanLens — درجة Clean Code لكل مطوّر، مستوى الثقة، حجم المساهمة، وجدول مخالفات بحالة الإسناد](media/screenshot-dashboard.png)

### كيف تعمل

1. **فحوص Git والقواعد** — تتأكد أنه مستودع به commits، وتقرأ `.clean-code-tracker.json` (أو قالبًا جاهزًا).
2. **الفحص** — 14 قاعدة Clean Code لـ JS/TS/JSX/TSX (AST) وPython (heuristic)، مع كشف التكرار.
3. **إعادة تشغيل التاريخ** — تمشي على أحدث 500 commit (قابل للضبط)، ولكل ملف معدّل تقارنه
   `--unified=0 -w -M -C` وتحلّل نسخته *قبل* و*بعد* الـ commit. بصمة مستقرة لكل مخالفة
   (`القاعدة + المسار + الرمز + السياق المُطبَّع`) تطابقها رغم تغيّر أرقام الأسطر.
4. **التصنيف والإسناد** — المخالفة `introduced` (تُحسب على مؤلف الـ commit) فقط إذا ظهرت أولًا
   على أسطر عدّلها (ثقة `high`) أو في رمز عدّله (`medium`)؛ وإلا `existing` (لا تُحسب) أو
   `fixed` (تُسجَّل كإصلاح) أو `excluded` أو `unattributed`.
5. **الدرجة** — لكل مطوّر ولكل فئة: `score = 100·e^(−adjustedDensity / scale)` حيث
   `adjustedDensity` هو النقاط الموزونة للمخالفات المُدخَلة لكل 1000 سطر كتبها، مُنكمِشة نحو
   متوسط المشروع؛ والنهائية `= duplication·0.30 + structure·0.45 + hygiene·0.25`. مستوى الثقة
   وعلامة "غير مُرتَّب" من كمية الكود الذي كتبه. النتائج مخزَّنة لكل commit فيعيد التشغيل تحليل الجديد فقط.

### كل شيء قابل للتخصيص

- **قواعد Clean Code** — تفعيل/تعطيل كل قاعدة من الـ 14، وضبط خطورتها
  (`low`/`medium`/`high`/`critical`) وحدّها في `.clean-code-tracker.json` (مرفوع، للفريق) أو
  ملف شخصي `.clean-code-tracker.local.json`. قوالب لـ JavaScript وReact وPython وDjango.
- **معايير التقييم والتحليل** — اضبط أوزان الخطورة، مقاييس الفئات، أوزان الفئات
  `0.30 / 0.45 / 0.25`، حدّ الترتيب، نافذة الـ commits (`maxCommits` / `since`)، وكل قوائم
  الاستثناء — من `.clean-code-tracker.json` **أو** من **إعدادات VS Code** (`cleanlens.*`،
  انظر [الإعدادات](#الإعدادات)).
- **الاستثناءات** — الافتراضية المعقولة (`node_modules`، `dist`، `build`، الملفات المولّدة،
  ملفات القفل، migrations…) **تُدمَج** مع أنماطك و`.gitignore` وعلامات `linguist-generated` — لا تُستبدَل.

> التوثيق الكامل والمعادلات وشرح المسار على
> [GitHub](https://github.com/MUSAALAHMED4/CleanLens#readme).

---

## نظرة عامة

يحلّل مستودع Git **على جهازك بالكامل**، ويعرض كل المساهمين ونشاطهم، و — بإعادة تشغيل كل commit ومقارنة الكود **قبل وبعد** — يَنسِب كل مخالفة **Clean Code** إلى المطوّر الذي **أدخلها فعليًا** (وليس آخر من عدّل الملف). لكل مطوّر درجة جودة عادلة مبنية على كثافة المخالفات التي أدخلها لكل 1000 سطر كتبها، مع Bayesian shrinkage حتى لا تُخدَع الدرجة بعيّنة صغيرة.

يأتي بـ **واجهتين فوق نواة تحليل واحدة**:

- **إضافة VS Code** — لوحة تفاعلية، **وتشخيص داخل المحرّر** يضع خطاً متعرّجاً تحت المخالفة أثناء الكتابة؛
- **أمر `cleanlens` (CLI)** — نفس التقرير نصّاً أو JSON، لتقارير الفريق وCI وفحص ما قبل الـ commit.

> **الخصوصية:** كل التحليل يجري محلياً. لا يُرفع الكود ولا بيانات المطورين إلى أي مكان، ولا حاجة لتسجيل دخول. انظر [docs/PRIVACY.md](docs/PRIVACY.md).

---

## المحتويات

- [ماذا تُنتج](#ماذا-تُنتج)
- [طريقتان للتشغيل](#طريقتان-للتشغيل)
- [البدء السريع](#البدء-السريع)
- [كيف تعمل — المسار الكامل](#كيف-تعمل--المسار-الكامل)
- [الـ 14 قاعدة بالتفصيل](#الـ-14-قاعدة-بالتفصيل)
- [ملف الإعدادات](#ملف-الإعدادات)
- [أوامر VS Code](#أوامر-vs-code)
- [التشخيص داخل المحرّر](#التشخيص-داخل-المحرّر)
- [الإعدادات](#الإعدادات)
- [دليل الـ CLI](#دليل-الـ-cli)
- [الأداء](#الأداء)
- [حدود يجب توضيحها للفريق](#حدود-يجب-توضيحها-للفريق)
- [بنية المشروع](#بنية-المشروع)
- [التطوير](#التطوير)

---

## ماذا تُنتج

تقريراً بإجماليات على مستوى المشروع وبطاقة لكل مطوّر:

```text
Developers: 5
Analyzed files: 287
Analyzed commits: 480
Total violations: 124
Unattributed: 3

Musa
  Clean Code Score: 73/100
    duplication 88 · structure 72 · hygiene 78
  Analyzed Lines: 3,140
  Confidence: Reliable
  Contribution: 42%
  New Violations: 39
  Fixed Violations: 12
  Existing Violations: 51 (informational)
  Weighted Violations: 118
  Net Quality Impact: +27
  Violation Density: 37.58 / KLOC
  Active days: 24
```

الدرجة متوسّط مرجّح لثلاث نِسَب فرعية
(`duplication ×0.30 + structure ×0.45 + hygiene ×0.25`)، وتُحسب فقط على المخالفات
التي **أدخلها** المطوّر (بثقة `high`/`medium`). المخالفات `existing` و`excluded`
و`unattributed` للمعلومات فقط. **Contribution** (كم كتب) يُعرَض بجانب الدرجة ولا
يُدمج فيها. مطوّر بلا كود محلَّل يأخذ `—` لا 100، ومن هو تحت حدّ الترتيب (1000 سطر
افتراضيًا) يُعرَض بلا ترتيب.

في الإضافة، النقر على أي مخالفة يفتح الملف عند السطر بالضبط. في الـ CLI، تُطبع نفس الأرقام على stdout (أو تُصدَّر JSON).

---

## طريقتان للتشغيل

| | إضافة VS Code | أمر `cleanlens` |
|---|---|---|
| **الأفضل لـ** | مطوّر أثناء العمل — يرى مخالفاته، ينقر يفتح الملف | تقارير الفريق الدورية، CI، فحص ما قبل الـ commit |
| **العرض** | لوحة تفاعلية: بطاقات، بحث، تصفية | نص أو `--json` على stdout |
| **يحتاج** | فتح المشروع في VS Code | أمر واحد؛ يعمل على خادم بلا واجهة |
| **الأتمتة** | لا | نعم — `--fail-on` يُرجع رمز خروج غير صفري |
| **نقطة الدخول** | [src/extension.ts](src/extension.ts) | [src/cli/index.ts](src/cli/index.ts) |

كلاهما يستدعي نفس الدالة [`analyzeRepository`](src/core/analyzeRepository.ts) — نفس القواعد، نفس الأرقام.

---

## البدء السريع

### في VS Code

1. افتح مجلداً يحتوي على مستودع Git.
2. نفّذ **CleanLens: Initialize Project** من لوحة الأوامر — يكتشف نوع المشروع، ويقترح قالب قواعد (JavaScript / React / Python / Django)، وينشئ `.clean-code-tracker.json` بعد موافقتك.
3. نفّذ **CleanLens: Run Analysis**.
4. تُفتح لوحة Dashboard تلقائياً؛ أعد فتحها في أي وقت بـ **CleanLens: Open Dashboard**.

### في الترمنال

```bash
# من حزمة مثبَّتة فيها
cleanlens

# أو دون تثبيت (بعد النشر)
npx cleanlens --violations
```

إن لم يوجد `.clean-code-tracker.json`، يعود الـ CLI إلى القيم الافتراضية (مع تحذير على stderr). استخدم `--preset <name>` لاختيار أساس مختلف دون ملف إعدادات.

---

## كيف تعمل — المسار الكامل

الواجهتان تستدعيان [`analyzeRepository(root, options)`](src/core/analyzeRepository.ts). سبع خطوات بالترتيب:

```
١. فحوص Git  →  ٢. قراءة القواعد  →  ٣. استخراج المطورين
                        ↓
٤. فحص ملفات الكود (14 قاعدة)  →  ٥. إسناد المخالفات (المشي على كل commit،
                                     مقارنة قبل/بعد، بصمة وتصنيف)  →  ٦. حساب الدرجة
                        ↓
                   ٧. العرض (Dashboard / stdout)
```

الخطوات ١–٦ شيفرة مشتركة بلا اعتماد على VS Code. الخطوة ٧ فقط تختلف بين الإضافة والـ CLI.

### ١. فحوص Git — [src/git/gitService.ts](src/git/gitService.ts)

```bash
git rev-parse --is-inside-work-tree   # هل هذا مستودع؟
git rev-parse HEAD                    # هل فيه commits؟
```

لو فشل أيّهما يتوقف التحليل برسالة واضحة. في الشيفرة هذا `AnalysisError`؛ الإضافة تعرضه كإشعار، والـ CLI يطبع `error: …` على stderr ويخرج بالرمز `2`.

### ٢. قراءة القواعد — [src/configuration/configLoader.ts](src/configuration/configLoader.ts) · [src/configuration/configValidator.ts](src/configuration/configValidator.ts)

- يقرأ `.clean-code-tracker.json` من جذر المشروع (يُتجاوَز عند تمرير `--preset` للـ CLI).
- يتحقق منه: `version` يساوي `1`، كل اسم قاعدة من الـ 14 المعروفة، كل `severity` من `low|medium|high|critical`، كل `limit` رقم موجب، `options` أرقام أو boolean. **أي خطأ يوقف التحليل ويُعرض لك.**
- لو وُجد `.clean-code-tracker.local.json` تُدمج قواعده **فوق** الرسمية — خاص بكل مطوّر ولا يغيّر التقرير الرسمي، ويُضاف إلى `.gitignore`.
- لو لا يوجد ملف، تُستخدم قيم افتراضية مع تحذير.

### ٣. استخراج المطورين — [src/git/contributors.ts](src/git/contributors.ts)

```bash
git log --no-merges --format="%aN|%aE|%aI"
```

كل سطر يعطي **الاسم · البريد · التاريخ**. تُجمَّع الـ commits حسب البريد (بحروف صغيرة):

| الحقل | كيف يُحسب |
|---|---|
| **أيام العمل** | مجموعة الأيام التقويمية الفريدة (`YYYY-MM-DD`)؛ 5 commits في يوم = يوم واحد |
| **أول/آخر مساهمة** | أصغر/أكبر تاريخ commit |

**دمج الهويات المكرّرة.** `git log` يحترم `.mailmap`، وفوق ذلك:

- المساهمون الذين يحملون **نفس الاسم** (بغضّ النظر عن الأحرف) يُدمجون تلقائيًا في
  مطوّر واحد — تُجمَع بريدُهم وأيام عملهم وcommits‑اتهم. للتعطيل:
  `cleanlens.mergeSameNameAuthors: false` (أو نفس المفتاح في `.clean-code-tracker.json`).
- للشخص نفسه **بأسماء/إيميلات مختلفة** (مثل `Musa` و`MUSAALAHMED4`) اذكرهم صراحةً:
  ```json
  "developers": [
    { "displayName": "Musa", "emails": ["musa@work.com", "12345+musa@users.noreply.github.com"] }
  ]
  ```
- عند دمج اسمين مختلفين يُعرَض المطوّر بالشكل `"الاسم الأساسي - الاسم الآخر"`
  (اسم أقدم مساهم أولًا) ليتّضح أن الهويتين دُمجتا.

### ٤. فحص الكود

#### ٤أ. اختيار الملفات — [src/analyzers/fileScanner.ts](src/analyzers/fileScanner.ts)

- يمشي على شجرة المجلدات recursively.
- **يُتجاهل دائماً:** `.git`, `node_modules`, `.svn`, `.hg`.
- **يُتجاهل حسب `exclude`:** كل نمط glob يُطابَق عبر المطابق في [src/analyzers/glob.ts](src/analyzers/glob.ts) (`**` → أي أجزاء مسار، `*` → داخل جزء واحد، `?` → حرف واحد). تُطابَق على المسار النسبي وعلى اسم الملف.
- **الامتدادات المقبولة:** `.js .jsx .mjs .cjs .ts .tsx .py`.
- أي ملف أكبر من 1 ميغابايت يُتخطّى.

#### ٤ب. اختيار المحلّل — [src/analyzers/runAnalyzers.ts](src/analyzers/runAnalyzers.ts)

حسب الامتداد: JS/TS → [jsAnalyzer](src/analyzers/jsAnalyzer.ts)، Python → [pyAnalyzer](src/analyzers/pyAnalyzer.ts). كل ملف يُقرأ نصّاً ويُمرَّر مع الإعدادات، ويُرجِع قائمة `RawFinding` (معرّف القاعدة + الملف + نطاق الأسطر + رسالة).

#### ٤ج. كيف يُحلَّل كل ملف

**JavaScript / TypeScript / JSX / TSX** — تحليل **AST** حقيقي عبر مترجم TypeScript، ثم مرور recursive واحد على كل عقدة.

- **التعقيد الدوري** يبدأ من 1 ويزيد 1 لكل `if`, `for`, `while`, `do`, `case` غير فارغة، `catch`, الشرط الثلاثي `?:`، وكل `&&` / `||` / `??` — دون النزول إلى الدوال المتداخلة.
- **عمق التداخل** عدّاد يزيد عند الدخول في `if / for / while / do / switch`؛ `else if` لا يضيف مستوى.
- **الكود غير المستخدم**: يُعدّ ظهور كل معرّف؛ استيراد/متغيّر/دالة غير مُصدَّرة يظهر اسمها مرة واحدة = يُبلَّغ عنها.

**Python** — بلا AST كامل؛ التحليل **heuristic** على المسافة البادئة والأنماط ([src/analyzers/pyAnalyzer.ts](src/analyzers/pyAnalyzer.ts)):

- حدود الكتلة من المسافة البادئة.
- التعقيد ≈ 1 + عدد `if / elif / for / while / except / and / or` داخل الجسم.
- `except …:` متبوع فقط بـ `pass` / `...` = فارغ. `print(` / `breakpoint(` = عبارة تصحيح. عمق التداخل = `المسافة ÷ 4`.
- المعاملات تُقرأ من توقيع `def` (مع تجاهل `self` / `cls` / `*args`).
- استيراد لا يتكرر اسمه = غير مستخدم.

#### ٤د. الكود المكرر — [src/analyzers/duplicateCode.ts](src/analyzers/duplicateCode.ts)

يعمل على **كل الملفات معاً**: تطبيع كل سطر، نافذة منزلقة من 6 أسطر (`options.minLines`) وحساب hash، وأي hash يظهر في مكانين → مخالفة تكرار تشير إلى الأول.

#### ٤هـ. من الاكتشاف إلى المخالفة — [src/analyzers/model.ts](src/analyzers/model.ts)

كل `RawFinding` يصبح `Violation` بـ `id` ثابت (لا تُحسب مرتين)، و`severity` من الإعدادات، ونطاق الأسطر. تُرتَّب حسب الخطورة.

### ٥. إسناد المخالفات لكل commit

[src/git/commitHistory.ts](src/git/commitHistory.ts) · [src/git/diffService.ts](src/git/diffService.ts) · [src/attribution/fingerprint.ts](src/attribution/fingerprint.ts) · [src/attribution/commitAttribution.ts](src/attribution/commitAttribution.ts) · [src/attribution/attributeReport.ts](src/attribution/attributeReport.ts)

يمشي المحرّك على أحدث **500** commit (غير الدمج، قابل للضبط) من الأقدم للأحدث. لكل commit، لكل ملف مصدري معدّل غير مستبعَد:

```bash
git diff --unified=0 -w -M -C <parent> <commit> -- <file>   # أي أسطر تغيّرت (يتجاهل المسافات، يتتبّع النقل/النسخ)
git cat-file --batch                                          # الـ blobs قبل / بعد (نداء واحد لكل commit)
```

تُحلَّل النسختان بنفس الـ 14 قاعدة، وكل مخالفة تأخذ **بصمة مستقرة** —
`hash(ruleId + normalizedPath + symbolName + normalizedCodeContext)` — لمطابقتها رغم تغيّر أرقام الأسطر.

| المقارنة قبل/بعد | الحالة | الأثر |
|---|---|---|
| البصمة في **بعد** فقط، على سطر أضافه/عدّله الـ commit | `introduced` · ثقة **high** | تُحسب على مؤلف الـ commit |
| البصمة في **بعد** فقط، ضمن رمز عدّله الـ commit | `introduced` · ثقة **medium** | تُحسب على مؤلف الـ commit |
| البصمة في **بعد** فقط، بلا دليل أن التعديل سببها | `introduced` · ثقة **low** | تُسجَّل، **لا تُقيَّم** |
| البصمة في **قبل** فقط | `fixed` | تُسجَّل كإصلاح لمؤلف الـ commit |
| البصمة في **الاثنتين** | `existing` | لا تُحسب على أحد |
| تعذّرت قراءة/تحليل نسخة | `unattributed` | للمعلومات فقط |
| ملف مولّد / vendored / مستبعَد | `excluded` | لا يُحلَّل إطلاقاً |

مخالفة في HEAD لم تظهر داخل نطاق الـ commits المحلَّل → `existing`. الـ commit الأول (بلا parent)
يُقارن بالشجرة الفارغة، فكل كوده جديد فعلاً. `.mailmap` يُطبَّق تلقائيًا. النتائج تُخزَّن مؤقتًا حسب
hash الـ commit فيعيد التشغيل تحليل الجديد فقط، ويُبطَل الـ cache تلقائيًا عند تغيّر القواعد أو الأوزان أو الاستثناءات.

### ٦. حساب الدرجة — [src/scoring/scoringConfig.ts](src/scoring/scoringConfig.ts) · [src/scoring/cleanCodeScore.ts](src/scoring/cleanCodeScore.ts)

أوزان الخطورة: `low=1، medium=3، high=5، critical=8`.
**الأسطر المحلَّلة** = الأسطر التي أضافها أو عدّلها المطوّر فعليًا (لا "الأسطر التي يملكها الآن").

يُقيَّم كل مطوّر على **كثافة المخالفات التي أدخلها** (بثقة high/medium فقط) لكل 1000 سطر محلَّل، لكل فئة:

| الفئة | الكثافة | scale (تُعطي ~37) |
|---|---|--:|
| **duplication** (`detectDuplicateCode` داخل الملف) | النقاط المرجّحة المُدخَلة ÷ الـ KLOC المحلَّل | `15` |
| **structure** (طول الدالة/الملف، المعاملات، التعقيد، التداخل، المسؤوليات، التوثيق) | نفسها | `45` |
| **hygiene** (كود غير مستخدَم، أسماء غامضة، معالجة الأخطاء، `catch` فارغ، أسرار، تنقيح) | نفسها | `38` |

```text
adjustedDensity(cat) = (weighted(cat) + projectDensity(cat) × 1) / (analyzedKLOC + 1)
categoryScore(cat)   = round(100 × e^(−adjustedDensity(cat) / scale(cat)))
CleanCodeScore       = round(dup × 0.30 + structure × 0.45 + hygiene × 0.25)
```

**عدالة الحجم — انكماش بايزي.** تُمزَج كل كثافة بكثافة المشروع بوزن يعتمد على كم كتب المطوّر
(`priorKLOC = 1`): صاحب 300 سطر يُسحَب بقوة نحو متوسّط المشروع، وصاحب 25 ألف سطر يحتفظ برقمه.
هذا يمنع عيّنة صغيرة نظيفة من نيل 100، ويمنع مساهمًا كبيرًا صادقًا من الظهور أسوأ من صغير.

**مستوى الثقة** من الأسطر المحلَّلة: `<300 insufficient`، `300–999 provisional`،
`1000–4999 reliable`، `≥5000 highly_reliable`. تحت حدّ الترتيب (`minLinesForRanking`، افتراضيًا **1000**)
يُعرَض المطوّر بلا ترتيب. من لا كود محلَّل له يأخذ `—` لا 100.

**الأثر الصافي** = `introducedWeighted − fixedWeighted` يُعرَض لكل مطوّر للسياق؛ إصلاح دَين كثير
مرئيّ لكنه لا يرفع الدرجة فوق 100.

**الجودة وحجم المساهمة منفصلان.** `Clean Code Score` (0–100) يقيس الجودة، و`Contribution`
(نسبة الأسطر المحلَّلة المكتوبة) يقيس الحجم — يُعرَضان جنبًا إلى جنب ولا يُدمجان.

كل الثوابت في [src/scoring/scoringConfig.ts](src/scoring/scoringConfig.ts) وقابلة للضبط من ملف الإعدادات / إعدادات VS Code.

### ٧. العرض

كائن `ProjectReport` الذي تُرجعه `analyzeRepository` يُعرَض:

- **الإضافة** — يُخزَّن في `ReportStore` ([src/views/treeProviders.ts](src/views/treeProviders.ts)) الذي يدفع التحديثات إلى الشريط الجانبي وإلى لوحة Webview ([src/views/dashboardHtml.ts](src/views/dashboardHtml.ts)): إحصاءات، بطاقة لكل مطوّر بشريط نسبة، وجدول مخالفات مع بحث وتصفية. النقر يفتح الملف عند السطر. كما يغذّي التقرير [التشخيص داخل المحرّر](#التشخيص-داخل-المحرّر).
- **الـ CLI** — يُنسَّق عبر [src/cli/format.ts](src/cli/format.ts) إلى الكتلة النصية أعلاه، أو `JSON.stringify` عند `--json`.

---

## الـ 14 قاعدة بالتفصيل

المرجع الكامل بالقيم الافتراضية وتغطية كل لغة: [docs/RULES.md](docs/RULES.md).

| معرّف القاعدة | يُبلَّغ عنها عندما | الحد الافتراضي |
|---|---|---|
| `maxFunctionLines` | الدالة أطول من الحد | 40 سطراً |
| `maxFileLines` | الملف أطول من الحد | 400 سطر |
| `maxParameters` | معاملات الدالة أكثر من الحد | 5 |
| `maxComplexity` | التعقيد الدوري يتجاوز الحد | 10 |
| `maxNestingDepth` | تداخل التحكّم أعمق من الحد | 4 |
| `detectDuplicateCode` | كتلة متطابقة تتكرر عبر المشروع | `options.minLines` = 6 |
| `detectUnusedCode` | استيراد / متغيّر / دالة لا يُستخدم | — |
| `requireClearVariableNames` | اسم مبهم مثل `data1` أو `x` | — |
| `requireErrorHandling` | عملية معرّضة للفشل دون `try` | — |
| `forbidEmptyCatchBlocks` | `catch` / `except` فارغ | — |
| `forbidHardcodedSecrets` | مفتاح API أو كلمة مرور في الكود | — |
| `forbidDebugStatements` | `console.log` / `debugger` / `print` / `breakpoint` | — |
| `requireSingleResponsibility` | صنف بعدد دوال كبير، أو دالة طويلة ومعقّدة معاً | `options.maxMethods` = 10 |
| `requireDocumentationForComplexCode` | تعقيد الدالة ≥ العتبة دون JSDoc / docstring | `options.complexityThreshold` = 15 |

**قواعد تقديرية** — `requireErrorHandling` و`requireSingleResponsibility` و`requireDocumentationForComplexCode` تقريبية وقد تُنتج إنذارات كاذبة. اخفض خطورتها أو ارفع حدودها إن أزعجت فريقك.

---

## ملف الإعدادات

يُنشأ `.clean-code-tracker.json` في جذر المشروع، ويُرفع إلى Git، ويُطبَّق على الجميع:

```json
{
  "version": 1,
  "rules": {
    "maxFunctionLines": { "enabled": true, "severity": "medium", "limit": 40 },
    "maxComplexity":     { "enabled": true, "severity": "high",   "limit": 10 },
    "forbidHardcodedSecrets": { "enabled": true, "severity": "critical" },
    "detectDuplicateCode": { "enabled": true, "severity": "medium", "options": { "minLines": 6 } }
  },
  "exclude": ["node_modules/**", "dist/**", "*.min.js", "migrations/**"]
}
```

يمكن لكل مطوّر إضافة `.clean-code-tracker.local.json` (نفس الصيغة، القواعد فقط) لتشديد ملاحظاته دون المساس بالتقرير الرسمي. أضفه إلى `.gitignore`.

---

## أوامر VS Code

| الأمر | ما يفعله |
|---|---|
| `CleanLens: Initialize Project` | يكتشف نوع المشروع، يختار قالباً، ينشئ `.clean-code-tracker.json` |
| `CleanLens: Configure Rules` | يفتح ملف الإعدادات (ويعرض التهيئة إن كان مفقوداً) |
| `CleanLens: Run Analysis` | يشغّل المسار كاملاً ويفتح Dashboard |
| `CleanLens: Open Dashboard` | يعيد فتح لوحة Webview |

---

## التشخيص داخل المحرّر

المخالفات تظهر **في المحرّر أثناء العمل** — دون الحاجة لتشغيل تحليل كامل أولاً. [src/views/diagnostics.ts](src/views/diagnostics.ts) يملك `DiagnosticCollection`، فتظهر كل مخالفة كأي نتيجة linter:

- **خط متعرّج** ملوّن تحت السطر (أو الأسطر) المخالف؛
- **hover** بعنوان القاعدة ورسالتها (مثل: *دالة طويلة: الدالة handleRequest تحتوي 63 سطراً (الحد 40).*)؛
- إدخال في لوحة **Problems** (`⇧⌘M`) مجمَّعاً حسب الملف؛
- علامة في **المسطرة** وفي تبويب الملف.

الخطورة تُطابَق مع مستويات VS Code:

| خطورة القاعدة | مستوى المحرّر |
|---|---|
| `critical`، `high` | خطأ (أحمر) |
| `medium` | تحذير (أصفر) |
| `low` | معلومة |

### مصدران

| المصدر | المُشغِّل | التغطية |
|---|---|---|
| **الكامل** | بعد **Run Analysis** | كل الـ 14 قاعدة، كل الملفات، مع `detectDuplicateCode` عبر الملفات |
| **الحيّ** | أثناء الكتابة (تأخير 400 مللي ثانية)، وعند فتح/حفظ الملف | قواعد الملف المُحرَّر **فقط** — بدون `detectDuplicateCode` وبدون الإسناد |

المصدر الحيّ يعيد تشغيل محلّل الملف الواحد فقط ([jsAnalyzer](src/analyzers/jsAnalyzer.ts) / [pyAnalyzer](src/analyzers/pyAnalyzer.ts)) للمستند النشط، باستخدام `.clean-code-tracker.json` الحالي — `FileSystemWatcher` يعيد تحميل القواعد لحظة تعديلها. أثناء تحرير ملف، يستبدل تشخيصه الحيّ مؤقتاً تشخيص التحليل الكامل لذلك الملف؛ ويستعيد **Run Analysis** التالي المجموعة الكاملة (بما فيها التكرار).

إن لم يُحلَّل النص أثناء التحرير، تُحفَظ التشخيصات السابقة بدل مسحها. وإغلاق الملف، أو إيقاف `cleanlens.liveDiagnostics`، يعيد الملف إلى تشخيص التحليل الكامل (أو يمسحه إن لم يُشغَّل تحليل بعد).

---

## الإعدادات

| الإعداد | الافتراضي | الأثر |
|---|---|---|
| `cleanlens.liveDiagnostics` | `true` | يضع خطاً متعرّجاً تحت المخالفات أثناء الكتابة قبل التحليل الكامل. اجعله `false` لعرض التشخيص بعد **Run Analysis** فقط. |
| `cleanlens.exclude` | `[]` | أنماط استبعاد إضافية، **تُدمَج** مع الافتراضية لا تستبدلها. |
| `cleanlens.excludeGenerated` | `true` | تخطّي الملفات المولّدة (`linguist-generated` أو ترويسة `@generated` / `DO NOT EDIT`). |
| `cleanlens.excludeMigrations` | `true` | تخطّي `**/migrations/**`. |
| `cleanlens.excludeLockFiles` | `true` | تخطّي `package-lock.json` و`yarn.lock` و`pnpm-lock.yaml`. |
| `cleanlens.mergeSameNameAuthors` | `true` | دمج المساهمين الذين يحملون نفس الاسم في مطوّر واحد. |
| `cleanlens.analysis.maxCommits` | `500` | المشي على أحدث N commit فقط. `0` = كل التاريخ. |
| `cleanlens.analysis.since` | `""` | المشي فقط على commits بعد هذا التاريخ (أي قيمة `git log --since`). |
| `cleanlens.scoring.minLinesForRanking` | `1000` | الأسطر المحلَّلة اللازمة لدخول الترتيب. |
| `cleanlens.cache.enabled` | `true` | تخزين نتائج الـ commits مؤقتًا فيعيد التشغيل تحليل الجديد فقط. |

**Run Analysis** قابل للإلغاء ويعرض التقدّم (`Analyzing commits (240/500)`).

تُفعَّل الإضافة عند `onStartupFinished`، فالمصدر الحيّ يعمل بمجرد انتهاء تحميل VS Code — دون الحاجة لفتح شريط CleanLens أولاً.

---

## دليل الـ CLI

### الصيغة

```bash
cleanlens [path] [options]
```

`path` — المستودع المطلوب تحليله. الافتراضي مجلد العمل الحالي. يجب أن يكون داخل شجرة عمل Git وبها commit واحد على الأقل.

### الخيارات

| الخيار | الأثر |
|---|---|
| `--json` | يطبع `ProjectReport` كاملاً بصيغة JSON منسّقة على stdout بدل التقرير النصي. يشمل كل شيء (المطورون، المخالفات مع `developerId`، نطاقات الأسطر). |
| `--markdown` | يطبع تقريراً كاملاً بالإنجليزية بصيغة Markdown بدل الملخّص النصي: بيانات التشغيل، معادلة النسبة، تفصيل حسب الخطورة والقاعدة، قسم لكل مطوّر، جدول **Files with violations** يسرد أرقام أسطر المخالفات، وجدول **All violations**. وجّهه إلى ملف `.md` للمشاركة. |
| `--violations` | في الوضع النصي، يطبع أيضاً كل مخالفة مرتّبة حسب الخطورة بالشكل `[severity] عنوان القاعدة — path:line (الحالة/الثقة؛ من أدخلها)`. يُتجاهَل مع `--json`. |
| `--preset <name>` | يتجاهل `.clean-code-tracker.json` ويستخدم أساساً جاهزاً: `javascript` أو `react` أو `python` أو `django`. |
| `--max-commits <n>` | المشي على أحدث N commit فقط للإسناد (افتراضيًا `500`). |
| `--full-history` | المشي على كامل تاريخ الـ commits (يتجاوز `--max-commits`). |
| `--since <date>` | المشي فقط على commits بعد هذا التاريخ (أي قيمة `git log --since`). |
| `--no-cache` | لا تقرأ ولا تكتب الـ cache (`$TMPDIR/cleanlens-cache`). |
| `--fail-on <severity>` | بعد طباعة التقرير، يخرج بالرمز **1** إذا وُجدت مخالفة عند `<severity>` أو أعلى (`low` \| `medium` \| `high` \| `critical`). هذه بوابة الجودة. |
| `-h`, `--help` | يطبع الاستخدام ويخرج بالرمز `0`. |

### مجاري الخرج

| المجرى | المحتوى |
|---|---|
| **stdout** | التقرير فقط — الكتلة النصية، أو JSON مع `--json` |
| **stderr** | التقدّم (`Scanning files (12/87)`) وأسطر `warning:` و`error:` |

فتبقى عمليات إعادة التوجيه نظيفة:

```bash
cleanlens --json > report.json          # JSON فقط في الملف
cleanlens --violations 2> /dev/null       # إخفاء التقدّم والتحذيرات
```

### رموز الخروج

| الرمز | المعنى |
|---|---|
| `0` | اكتمل التحليل (ولم يُفعَّل `--fail-on` إن مُرِّر) |
| `1` | `--fail-on` تطابق — توجد مخالفات عند الخطورة المحددة أو أعلى |
| `2` | تعذّر التحليل — ليس مستودع Git، لا commits، إعدادات غير صالحة، أو خيار خاطئ |

### أمثلة

```bash
# تقرير مقروء للمستودع الحالي
cleanlens

# سرد كامل، بقالب Django بدل ملف الإعدادات
cleanlens ./services/api --preset django --violations

# مقروء آلياً، للوحة أو للمقارنة بين تشغيلين
cleanlens --json > clean-code-$(date +%F).json

# بوابة جودة: أفشل البناء عند أي مخالفة high أو critical
cleanlens --fail-on high
```

### GitHub Actions

```yaml
name: clean-code
on: [pull_request]
jobs:
  analyze:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0          # git blame يحتاج التاريخ الكامل
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npx cleanlens --fail-on critical
```

`fetch-depth: 0` مهم: النسخة الضحلة (shallow) بلا تاريخ كافٍ، فيتراجع الإسناد إلى commits قليلة وتظهر معظم المخالفات كـ `existing`.

### خطاف ما قبل الـ commit

```bash
# .git/hooks/pre-commit  (chmod +x)
#!/bin/sh
npx cleanlens --fail-on critical || {
  echo "Commit blocked: critical Clean Code violations."
  exit 1
}
```

---

## الأداء

- التحليل **عند الطلب فقط**، مع تقرير تقدّم وزر إلغاء.
- المشي على الـ commits **مخزَّن مؤقتًا حسب hash الـ commit** (`$TMPDIR/cleanlens-cache`
  للـ CLI أو تخزين الإضافة العام)؛ إعادة التشغيل تحلّل الجديد فقط، ويُبطَل الـ cache
  تلقائيًا عند تغيّر القواعد أو الأوزان أو الاستثناءات.
- يُمشى على **أحدث 500 commit** فقط افتراضيًا (`analysis.maxCommits`).
- نداءات Git مُجمَّعة — `git log` واحد، ثم **`git diff` واحد + `git cat-file --batch` واحد لكل commit** (لا نداء لكل ملف)، وتُحلَّل الـ commits **12 على التوازي**. كل نسخة ملف تُحلَّل مرة واحدة (حسب blob sha).
- `node_modules` والبيئات الافتراضية والمجلدات المولّدة تُستثنى قبل قراءة أي ملف.
- الملفات فوق 1 ميغابايت والامتدادات غير المصدرية تُتخطّى.

---

## حدود يجب توضيحها للفريق

- الإسناد يقارن مخالفات الملف **قبل وبعد كل commit**، ويحاسب المطوّر فقط على ما يظهر
  أولًا على أسطر عدّلها (أو في رمز عدّله) — تعديل حرف واحد لم يعد ينقل ملفًا كاملًا.
  إعادة التنسيق (المسافات) تُتجاهَل (`-w`)، والنقل/النسخ يُتتبَّع (`-M -C`)، وما يفوت Git
  يقع ضمن `existing`/`low` ولا يُحاسَب عليه.
- تُحلَّل ملفات **JS/TS وPython** فقط؛ غيرها يُعدّ غير محلَّل.
- المخالفات الأقدم من نطاق الـ commits المحلَّل تظهر `existing` ولا تُحاسَب. وسّع
  `analysis.maxCommits` (أو `--full-history`) للتغطية الكاملة.
- كشف التكرار عبر الملفات يجري على لقطة HEAD فقط؛ إشارة التكرار لكل commit داخل الملف.
- درجة Clean Code **مؤشر إرشادي** لتحسين جودة المشروع، لا حكم مطلق على المطوّر. اعرضها دائمًا بجانب تفاصيل المخالفات ومستوى الثقة ومجموعة القواعد.

---

## بنية المشروع

```text
src/
├── extension.ts              تفعيل VS Code، الأوامر، واجهة التقدّم
├── core/
│   └── analyzeRepository.ts   المسار المشترك (خطوات ١–٦)، بلا VS Code
├── cli/
│   ├── index.ts               تحليل الوسائط، رموز الخروج، stdout/stderr
│   └── format.ts              ProjectReport → نص؛ فحص ‎--fail-on
├── git/
│   ├── gitService.ts          فحوص المستودع + git log
│   ├── contributors.ts        تجميع المطورين، أيام العمل، أول/آخر مساهمة
│   ├── commitHistory.ts       أحدث N commit (غير دمج) من الأقدم
│   ├── diffService.ts         الملفات المتغيّرة، نطاقات الأسطر، الـ blobs
│   └── blameService.ts        تحليل git blame --line-porcelain + cache
├── cache/
│   └── analysisCache.ts       cache لكل commit، إبطال بـ config-hash
├── configuration/
│   ├── types.ts               معرّفات القواعد الـ 14 + عناوينها
│   ├── excludes.ts            الاستثناءات الافتراضية + دمج .gitignore/.gitattributes
│   ├── presets.ts             قوالب React / Django / Python / JavaScript
│   ├── configLoader.ts        القراءة + دمج الملف المحلي
│   └── configValidator.ts     التحقق من الصيغة
├── analyzers/
│   ├── fileScanner.ts         المرور على المجلدات + أنماط exclude
│   ├── glob.ts                مطابق glob مصغّر
│   ├── jsAnalyzer.ts          قواعد AST لـ JS/TS/JSX/TSX (+ أسماء الرموز)
│   ├── pyAnalyzer.ts          قواعد heuristic لـ Python (+ أسماء الرموز)
│   ├── duplicateCode.ts       كشف التكرار
│   ├── analyzeRevision.ts     تحليل نسخة ملف + بصمة
│   ├── secrets.ts / names.ts  heuristics مشتركة
│   ├── model.ts               اكتشاف → مخالفة، ربط الخطورة
│   └── runAnalyzers.ts        تنسيق فحص HEAD
├── attribution/
│   ├── ownership.ts           مساعدات إسناد HEAD
│   ├── fingerprint.ts         بصمة مستقرة لكل مخالفة
│   ├── commitAttribution.ts   المشي على الـ commits، مقارنة قبل/بعد، تصنيف
│   └── attributeReport.ts     الدمج مع HEAD وحساب درجة كل مطوّر
├── scoring/
│   ├── scoringConfig.ts       كل الثوابت + مستويات الثقة
│   └── cleanCodeScore.ts      معادلة الكثافة → الدرجة
└── views/
    ├── treeProviders.ts       الشريط الجانبي: Dashboard / Developers / Violations
    ├── diagnostics.ts         DiagnosticCollection: المصدر الكامل + الحيّ
    ├── dashboardHtml.ts       باني HTML نقي للـ Webview
    └── dashboardPanel.ts      لوحة Webview + تمرير الرسائل
```

---

## التطوير

```bash
npm install
npm run build            # يبني dist/extension.js و dist/cli.js
npm run build:extension  # الإضافة فقط
npm run build:cli        # الـ CLI فقط
npm test                 # اختبارات وحدة وتكامل (node:test)
npm run lint
npm run typecheck
```

- اضغط `F5` لتشغيل نافذة Extension Development Host.
- شغّل الـ CLI محلياً بـ `node dist/cli.js …` بعد البناء.
- لبناء حزمة `.vsix`: `npm run package`.


---

## المطوّر والرخصة

من إنشاء وصيانة [**MUSAALAHMED4**](https://github.com/MUSAALAHMED4) (موسى الأحمد). مرخّص تحت MIT — انظر [LICENSE.txt](LICENSE.txt).

</div>
