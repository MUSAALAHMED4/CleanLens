<div dir="rtl">

# Clean Code Tracker

[English](README.md) · **العربية**

يحلّل مستودع Git **على جهازك بالكامل**، ويعرض كل المساهمين ونشاطهم، ويربط كل مخالفة **Clean Code** بالمطوّر صاحب آخر تعديل على ذلك الكود، ويحسب نسبة جودة تقديرية لكل مطوّر.

يأتي بـ **واجهتين فوق نواة تحليل واحدة**:

- **إضافة VS Code** — لوحة تفاعلية، **وتشخيص داخل المحرّر** يضع خطاً متعرّجاً تحت المخالفة أثناء الكتابة؛
- **أمر `clean-code-tracker` (CLI)** — نفس التقرير نصّاً أو JSON، لتقارير الفريق وCI وفحص ما قبل الـ commit.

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
Total violations: 124
Unattributed: 3
Analyzed files: 287

Musa
  Clean Code score: 73
    duplication 88 · structure 72 · hygiene 78
  Violations: 39
  Weighted points: 118
  Attributed lines: 3,140
  Active days: 24
  First contribution: 2026-01-10
  Last contribution:  2026-09-07
```

في الإضافة، النقر على أي مخالفة يفتح الملف عند السطر بالضبط. في الـ CLI، تُطبع نفس الأرقام على stdout (أو تُصدَّر JSON).

---

## طريقتان للتشغيل

| | إضافة VS Code | أمر `clean-code-tracker` |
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
2. نفّذ **Clean Code Tracker: Initialize Project** من لوحة الأوامر — يكتشف نوع المشروع، ويقترح قالب قواعد (JavaScript / React / Python / Django)، وينشئ `.clean-code-tracker.json` بعد موافقتك.
3. نفّذ **Clean Code Tracker: Run Analysis**.
4. تُفتح لوحة Dashboard تلقائياً؛ أعد فتحها في أي وقت بـ **Clean Code Tracker: Open Dashboard**.

### في الترمنال

```bash
# من حزمة مثبَّتة فيها
clean-code-tracker

# أو دون تثبيت (بعد النشر)
npx clean-code-tracker --violations
```

إن لم يوجد `.clean-code-tracker.json`، يعود الـ CLI إلى القيم الافتراضية (مع تحذير على stderr). استخدم `--preset <name>` لاختيار أساس مختلف دون ملف إعدادات.

---

## كيف تعمل — المسار الكامل

الواجهتان تستدعيان [`analyzeRepository(root, options)`](src/core/analyzeRepository.ts). سبع خطوات بالترتيب:

```
١. فحوص Git  →  ٢. قراءة القواعد  →  ٣. استخراج المطورين
                        ↓
٤. فحص ملفات الكود (14 قاعدة)  →  ٥. إسناد المخالفات (git blame)  →  ٦. حساب النسبة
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

`git log` يحترم `.mailmap`، فالهويات المتعددة لشخص واحد تُدمج مسبقاً.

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

### ٥. إسناد المخالفات عبر git blame

[src/git/blameService.ts](src/git/blameService.ts) · [src/attribution/ownership.ts](src/attribution/ownership.ts) · [src/attribution/attributeReport.ts](src/attribution/attributeReport.ts)

لكل ملف محلَّل:

```bash
git blame --line-porcelain -w -M -- <file>
```

- `-w` يتجاهل تغييرات المسافات فقط، `-M` يتتبّع الأسطر المنقولة.
- تُحلَّل المخرجات إلى خريطة `سطر → { sha، بريد، اسم }`، مع cache لكل ملف.

ثم لكل مخالفة (`attributeRange`):

| نطاق المخالفة | القاعدة |
|---|---|
| سطر واحد (مثل `console.log`) | مؤلف ذلك السطر |
| دالة كاملة أو ملف (نطاق) | **تصويت الأغلبية** — صاحب أكثر الأسطر الحالية داخل النطاق |
| ملف غير مثبَّت في Git | `git blame` يفشل → المخالفة إلى قسم **«Unattributed»** |
| سطر `Not Committed Yet` | بلا مؤلف |

بريد المؤلف يُربط بمعرّف المطوّر عبر خريطة من قائمة المطورين. `.mailmap` يُطبَّق تلقائياً في `git log` و`git blame`.

### ٦. حساب النسبة — [src/scoring/cleanCodeScore.ts](src/scoring/cleanCodeScore.ts)

أوزان الخطورة: `low=1، medium=3، high=5، critical=10`.
الأسطر المنسوبة = الأسطر الحالية التي يملكها المطوّر في كل الملفات المحلَّلة (من بيانات blame نفسها).

النسبة هي **متوسّط ثلاث نِسَب فرعية**، كل واحدة كثافة تُمرَّر عبر منحنى `100 · e^(−density / scale)`
(بلا قصّ حادّ):

| الفئة | القواعد | الكثافة | scale (تُعطي ~37) |
|---|---|---|--:|
| **duplication** | `detectDuplicateCode` | نسبة أسطر المطوّر التي تقع داخل كتلة مكرّرة (بعد دمج النوافذ المتداخلة) | `0.18` |
| **structure** | طول الدالة/الملف، المعاملات، التعقيد، التداخل، المسؤوليات، التوثيق | النقاط المرجّحة ÷ (الأسطر ÷ 1000) | `24` |
| **hygiene** | كود غير مستخدَم، أسماء غامضة، معالجة الأخطاء، `catch` فارغ، أسرار، عبارات تنقيح | النقاط المرجّحة ÷ (الأسطر ÷ 1000) | `22` |

```text
sub_c            = round(100 × e^(−density_c / scale_c))
Clean Code score = round((sub_duplication + sub_structure + sub_hygiene) / 3)
```

**عدالة الحجم — انكماش بايزي.** الكثافة لا تعاقب من يكتب كوداً نظيفاً *أكثر* (المعدّل ثابت)،
لكن العيّنة *الصغيرة* تأخذ نسبة عالية غير مستحقّة — 200 سطر نظيف يجب ألّا يبدو "أفضل من"
20 ألف سطر بمعدّل واقعي. لذا تُمزَج كثافة كل مطوّر بكثافة المشروع، بوزن يعتمد على كم كتب:

```text
adjusted_density = (dev_points + PRIOR_KLOC × project_density) / (dev_KLOC + PRIOR_KLOC)   PRIOR_KLOC = 1
```

مطوّر بـ 300 سطر يُخفَّف ~4× نحو متوسّط المشروع؛ مطوّر بـ 25 ألف سطر يتحرّك ~4% ويحتفظ برقمه.
تحت `MIN_LINES_TO_SCORE` (100) لا نسبة إطلاقاً.

مطوّر **لا يبقى له كود** في `HEAD` نسبتُه `null` (تُعرَض `—`)، وهي ليست 100.
`PRIOR_KLOC` و`MIN_LINES_TO_SCORE` والمقاييس في `src/scoring/cleanCodeScore.ts`.

المقاييس معايَرة على عدّة مستودعات حقيقية بحيث يقع الكود جيّد الصيانة تقريباً بين 65 و80،
وذو الدَّين الحقيقي بين 40 و55. تعامَل مع الرقم كـ**مقارنة نسبية** — مفيد لترتيب الأشخاص أو
المشاريع ومتابعة الاتجاه — لا كدرجة مطلقة.

لماذا ثلاث فئات: مقام واحد `نقاط ÷ أسطر` كان يجعل بُعداً واحداً صاخباً (غالباً كشف التكرار، الذي كان
يُصدر مخالفة لكل نافذة متداخلة) يسحق النسبة كلها. التقسيم حسب الفئة — ودمج نوافذ التكرار المتداخلة في
مخالفة واحدة لكل كتلة — يُبقي الرقم صادقاً ويُظهر *أين* الدين التقني.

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
| `Clean Code Tracker: Initialize Project` | يكتشف نوع المشروع، يختار قالباً، ينشئ `.clean-code-tracker.json` |
| `Clean Code Tracker: Configure Rules` | يفتح ملف الإعدادات (ويعرض التهيئة إن كان مفقوداً) |
| `Clean Code Tracker: Run Analysis` | يشغّل المسار كاملاً ويفتح Dashboard |
| `Clean Code Tracker: Open Dashboard` | يعيد فتح لوحة Webview |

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

إن لم يُحلَّل النص أثناء التحرير، تُحفَظ التشخيصات السابقة بدل مسحها. وإغلاق الملف، أو إيقاف `cleanCodeTracker.liveDiagnostics`، يعيد الملف إلى تشخيص التحليل الكامل (أو يمسحه إن لم يُشغَّل تحليل بعد).

---

## الإعدادات

| الإعداد | الافتراضي | الأثر |
|---|---|---|
| `cleanCodeTracker.liveDiagnostics` | `true` | يضع خطاً متعرّجاً تحت المخالفات أثناء الكتابة قبل التحليل الكامل. اجعله `false` لعرض التشخيص بعد **Run Analysis** فقط. |

تُفعَّل الإضافة عند `onStartupFinished`، فالمصدر الحيّ يعمل بمجرد انتهاء تحميل VS Code — دون الحاجة لفتح شريط Clean Code Tracker أولاً.

---

## دليل الـ CLI

### الصيغة

```bash
clean-code-tracker [path] [options]
```

`path` — المستودع المطلوب تحليله. الافتراضي مجلد العمل الحالي. يجب أن يكون داخل شجرة عمل Git وبها commit واحد على الأقل.

### الخيارات

| الخيار | الأثر |
|---|---|
| `--json` | يطبع `ProjectReport` كاملاً بصيغة JSON منسّقة على stdout بدل التقرير النصي. يشمل كل شيء (المطورون، المخالفات مع `developerId`، نطاقات الأسطر). |
| `--markdown` | يطبع تقريراً كاملاً بالإنجليزية بصيغة Markdown بدل الملخّص النصي: بيانات التشغيل، معادلة النسبة، تفصيل حسب الخطورة والقاعدة، قسم لكل مطوّر، جدول **Files with violations** يسرد أرقام أسطر المخالفات، وجدول **All violations**. وجّهه إلى ملف `.md` للمشاركة. |
| `--violations` | في الوضع النصي، يطبع أيضاً كل مخالفة مرتّبة حسب الخطورة بالشكل `[severity] عنوان القاعدة — path:line (المطوّر)`. يُتجاهَل مع `--json` (الـ JSON يحويها دائماً). |
| `--preset <name>` | يتجاهل `.clean-code-tracker.json` ويستخدم أساساً جاهزاً: `javascript` أو `react` أو `python` أو `django`. مفيد في CI حين لا تريد الاعتماد على ملف إعدادات مرفوع، أو للمقارنة مع الافتراضي. |
| `--fail-on <severity>` | بعد طباعة التقرير، يخرج بالرمز **1** إذا وُجدت مخالفة عند `<severity>` أو أعلى (`low` \| `medium` \| `high` \| `critical`). هذه بوابة الجودة. |
| `-h`, `--help` | يطبع الاستخدام ويخرج بالرمز `0`. |

### مجاري الخرج

| المجرى | المحتوى |
|---|---|
| **stdout** | التقرير فقط — الكتلة النصية، أو JSON مع `--json` |
| **stderr** | التقدّم (`Scanning files (12/87)`) وأسطر `warning:` و`error:` |

فتبقى عمليات إعادة التوجيه نظيفة:

```bash
clean-code-tracker --json > report.json          # JSON فقط في الملف
clean-code-tracker --violations 2> /dev/null       # إخفاء التقدّم والتحذيرات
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
clean-code-tracker

# سرد كامل، بقالب Django بدل ملف الإعدادات
clean-code-tracker ./services/api --preset django --violations

# مقروء آلياً، للوحة أو للمقارنة بين تشغيلين
clean-code-tracker --json > clean-code-$(date +%F).json

# بوابة جودة: أفشل البناء عند أي مخالفة high أو critical
clean-code-tracker --fail-on high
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
      - run: npx clean-code-tracker --fail-on critical
```

`fetch-depth: 0` مهم: النسخة الضحلة (shallow) بلا تاريخ blame، فكل المخالفات ستقع تحت **Unattributed**.

### خطاف ما قبل الـ commit

```bash
# .git/hooks/pre-commit  (chmod +x)
#!/bin/sh
npx clean-code-tracker --fail-on critical || {
  echo "Commit blocked: critical Clean Code violations."
  exit 1
}
```

---

## الأداء

- التحليل **عند الطلب فقط**، مع تقرير تقدّم.
- `git blame` يُشغَّل **مرة لكل ملف**، لا مرة لكل سطر، ونتائجه cache.
- `node_modules` والبيئات الافتراضية والمجلدات المولّدة تُستثنى قبل قراءة أي ملف.
- الملفات فوق 1 ميغابايت والامتدادات غير المصدرية تُتخطّى.

---

## حدود يجب توضيحها للفريق

- الإسناد يعكس **آخر تغيير مسجَّل في Git**، لا من كتب المنطق أولاً. تعديل حرف واحد ينقل ملكية ذلك السطر.
- إعادة تنسيق شاملة (Prettier / Black) قد تنقل ملكية أسطر كثيرة. `-w` يخفّف حالات المسافات فقط.
- `git blame` يرى فقط **الحالة الحالية** للأسطر؛ الكود المحذوف لا يُحاسَب عليه أحد.
- النسخة الضحلة (`git clone --depth 1` وبعض إعدادات CI) بلا تاريخ blame — كل شيء يصبح Unattributed. اجلب التاريخ الكامل.
- نسبة Clean Code **مؤشر إرشادي** لتحسين جودة المشروع، لا حكم مطلق على المطوّر. اعرضها دائماً بجانب تفاصيل المخالفات ومجموعة القواعد.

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
│   └── blameService.ts        تحليل git blame --line-porcelain + cache
├── configuration/
│   ├── types.ts               معرّفات القواعد الـ 14 + عناوينها
│   ├── presets.ts             قوالب React / Django / Python / JavaScript
│   ├── configLoader.ts        القراءة + دمج الملف المحلي
│   └── configValidator.ts     التحقق من الصيغة
├── analyzers/
│   ├── fileScanner.ts         المرور على المجلدات + أنماط exclude
│   ├── glob.ts                مطابق glob مصغّر
│   ├── jsAnalyzer.ts          قواعد AST لـ JS/TS/JSX/TSX
│   ├── pyAnalyzer.ts          قواعد heuristic لـ Python
│   ├── duplicateCode.ts       التكرار عبر المشروع
│   ├── secrets.ts / names.ts  heuristics مشتركة
│   ├── model.ts               اكتشاف → مخالفة، ربط الخطورة
│   └── runAnalyzers.ts        تنسيق الفحص
├── attribution/
│   ├── ownership.ts           إسناد السطر/النطاق، عدّ الأسطر
│   └── attributeReport.ts     تعيين developerId، إعادة حساب مؤشرات كل مطوّر
├── scoring/
│   └── cleanCodeScore.ts      أوزان الخطورة + معادلة النسبة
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

</div>
