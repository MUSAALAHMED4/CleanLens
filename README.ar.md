<div dir="rtl">

# Clean Code Tracker

[English](README.md) · **العربية**

إضافة **VS Code** مجانية تحلّل مستودع Git على جهازك بالكامل، وتعرض كل المساهمين ونشاطهم، وتربط كل مخالفة **Clean Code** بالمطوّر صاحب آخر تعديل على ذلك الكود، وتحسب نسبة جودة تقديرية لكل مطوّر.

> **الخصوصية:** كل التحليل يجري محلياً. لا يُرفع الكود ولا بيانات المطورين إلى أي مكان، ولا حاجة لتسجيل دخول. انظر [docs/PRIVACY.md](docs/PRIVACY.md).

---

## المحتويات

- [ماذا تُنتج](#ماذا-تُنتج)
- [البدء السريع](#البدء-السريع)
- [كيف تعمل — المسار الكامل](#كيف-تعمل--المسار-الكامل)
  - [١. فحوص Git](#١-فحوص-git)
  - [٢. قراءة القواعد](#٢-قراءة-القواعد)
  - [٣. استخراج المطورين](#٣-استخراج-المطورين)
  - [٤. فحص الكود](#٤-فحص-الكود)
  - [٥. إسناد المخالفات عبر git blame](#٥-إسناد-المخالفات-عبر-git-blame)
  - [٦. حساب النسبة والعرض](#٦-حساب-النسبة-والعرض)
- [الـ 14 قاعدة بالتفصيل](#الـ-14-قاعدة-بالتفصيل)
- [ملف الإعدادات](#ملف-الإعدادات)
- [الأوامر](#الأوامر)
- [الأداء](#الأداء)
- [حدود يجب توضيحها للفريق](#حدود-يجب-توضيحها-للفريق)
- [بنية المشروع](#بنية-المشروع)
- [التطوير](#التطوير)

---

## ماذا تُنتج

تقريراً بإجماليات على مستوى المشروع وبطاقة لكل مطوّر:

```text
عدد المطورين: 5
إجمالي المخالفات: 124
غير منسوبة: 3
الملفات المحللة: 287

موسى
  نسبة Clean Code: 73%
  المخالفات: 39
  النقاط المرجّحة: 118
  الأسطر المنسوبة: 3,140
  أيام العمل: 24
  أول مساهمة: 2026-01-10
  آخر مساهمة: 2026-09-07
```

النقر على أي مخالفة يفتح الملف عند السطر المحدد.

---

## البدء السريع

1. افتح مجلداً يحتوي على مستودع Git.
2. نفّذ **Clean Code Tracker: Initialize Project** من لوحة الأوامر — يكتشف نوع المشروع، ويقترح قالب قواعد (JavaScript / React / Python / Django)، وينشئ `.clean-code-tracker.json` بعد موافقتك.
3. نفّذ **Clean Code Tracker: Run Analysis**.
4. تُفتح لوحة Dashboard تلقائياً؛ أعد فتحها في أي وقت بـ **Clean Code Tracker: Open Dashboard**.

---

## كيف تعمل — المسار الكامل

كل شيء يبدأ بأمر **Run Analysis** (الدالة `runAnalysis` في [src/extension.ts](src/extension.ts)). تُنفَّذ ست خطوات بالترتيب:

```
١. فحوص Git  →  ٢. قراءة القواعد  →  ٣. استخراج المطورين
                        ↓
٤. فحص ملفات الكود (14 قاعدة)  →  ٥. إسناد المخالفات (git blame)  →  ٦. النسبة + Dashboard
```

### ١. فحوص Git

[src/git/gitService.ts](src/git/gitService.ts)

```bash
git rev-parse --is-inside-work-tree   # هل هذا مستودع؟
git rev-parse HEAD                    # هل فيه commits؟
```

لو فشل أيّهما، يتوقف التحليل برسالة واضحة (ليس مستودع Git / لا commits).

### ٢. قراءة القواعد

[src/configuration/configLoader.ts](src/configuration/configLoader.ts) · [src/configuration/configValidator.ts](src/configuration/configValidator.ts)

- يقرأ `.clean-code-tracker.json` من جذر المشروع.
- يتحقق منه: `version` يساوي `1`، كل اسم قاعدة من الـ 14 المعروفة، كل `severity` من `low|medium|high|critical`، كل `limit` رقم موجب، `options` أرقام أو boolean. **أي خطأ يوقف التحليل ويُعرض لك.**
- لو وُجد `.clean-code-tracker.local.json` تُدمج قواعده **فوق** الرسمية — هذا خاص بكل مطوّر ولا يغيّر التقرير الرسمي أبداً، ويُضاف إلى `.gitignore`.
- لو لا يوجد ملف إطلاقاً، تُستخدم قيم افتراضية مع تحذير.

### ٣. استخراج المطورين

[src/git/contributors.ts](src/git/contributors.ts)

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

قلب الإضافة.

#### ٤أ. اختيار الملفات — [src/analyzers/fileScanner.ts](src/analyzers/fileScanner.ts)

- يمشي على شجرة المجلدات recursively.
- **يُتجاهل دائماً:** `.git`, `node_modules`, `.svn`, `.hg`.
- **يُتجاهل حسب `exclude`:** كل نمط glob من الإعدادات يُطابَق عبر المطابق الصغير في [src/analyzers/glob.ts](src/analyzers/glob.ts) (`**` → أي جزء/أجزاء من المسار، `*` → داخل جزء واحد، `?` → حرف واحد). تُطابَق الأنماط على المسار النسبي وعلى اسم الملف.
- **الامتدادات المقبولة:** `.js .jsx .mjs .cjs .ts .tsx .py`.
- أي ملف أكبر من 1 ميغابايت يُتخطّى.

#### ٤ب. اختيار المحلّل — [src/analyzers/runAnalyzers.ts](src/analyzers/runAnalyzers.ts)

حسب الامتداد: JS/TS → [jsAnalyzer](src/analyzers/jsAnalyzer.ts)، Python → [pyAnalyzer](src/analyzers/pyAnalyzer.ts). كل ملف يُقرأ نصّاً ويُمرَّر مع الإعدادات، ويُرجِع قائمة «اكتشافات» (`RawFinding`: معرّف القاعدة + الملف + نطاق الأسطر + رسالة).

#### ٤ج. كيف يُحلَّل كل ملف

**JavaScript / TypeScript / JSX / TSX** — تحليل **AST** حقيقي عبر مترجم TypeScript (`ts.createSourceFile` مع مؤشرات الأب)، ثم مرور recursive واحد على كل عقدة. العقد الشبيهة بالدوال المفحوصة: تعريفات/تعابير الدوال، الدوال السهمية، الدوال داخل الأصناف، المُنشئات، accessors.

- **التعقيد الدوري** يبدأ من 1 ويزيد 1 لكل `if`, `for`, `for..in`, `for..of`, `while`, `do`, `case` غير فارغة، `catch`, الشرط الثلاثي `?:`، وكل `&&` / `||` / `??` — دون النزول إلى الدوال المتداخلة (تُحسب وحدها).
- **عمق التداخل** عدّاد يزيد عند الدخول في `if / for / while / do / switch`؛ `else if` لا يضيف مستوى.
- **الكود غير المستخدم**: يُعدّ ظهور كل معرّف في الملف؛ استيراد/متغيّر/دالة (غير مُصدَّرة) يظهر اسمها مرة واحدة (تعريفها) = يُبلَّغ عنها.

**Python** — لا يوجد AST كامل؛ التحليل **heuristic** على المسافة البادئة والأنماط النصية ([src/analyzers/pyAnalyzer.ts](src/analyzers/pyAnalyzer.ts)):

- حدود الكتلة من المسافة البادئة (تنتهي عند أول سطر يرجع لمسافة ≤ مسافة الترويسة).
- التعقيد ≈ 1 + عدد `if / elif / for / while / except / and / or` داخل الجسم.
- `except …:` متبوع فقط بـ `pass` / `...` = فارغ. `print(` / `breakpoint(` = عبارة تصحيح. عمق التداخل = `المسافة ÷ 4`.
- المعاملات تُقرأ من توقيع `def` (مع تجاهل `self` / `cls` / `*args`).
- استيراد لا يتكرر اسمه لاحقاً = غير مستخدم.

#### ٤د. الكود المكرر — [src/analyzers/duplicateCode.ts](src/analyzers/duplicateCode.ts)

يعمل على **كل الملفات المحلَّلة معاً**:

1. تطبيع كل سطر (قص الفراغات، حذف التعليقات، تجاهل الأسطر التافهة مثل `}` وحده).
2. نافذة منزلقة من 6 أسطر (قابلة للضبط عبر `options.minLines`) وحساب hash لكل نافذة.
3. أي hash يظهر في مكانين مختلفين → مخالفة تكرار على الظهور اللاحق، تشير إلى الأول.

#### ٤هـ. من الاكتشاف إلى المخالفة — [src/analyzers/model.ts](src/analyzers/model.ts)

كل `RawFinding` يصبح `Violation` بـ `id` (hash ثابت حتى لا تُحسب المخالفة مرتين)، و`severity` من الإعدادات، ونطاق الملف/الأسطر. تُرتَّب المخالفات حسب الخطورة.

### ٥. إسناد المخالفات عبر git blame

[src/git/blameService.ts](src/git/blameService.ts) · [src/attribution/ownership.ts](src/attribution/ownership.ts) · [src/attribution/attributeReport.ts](src/attribution/attributeReport.ts)

لكل ملف محلَّل:

```bash
git blame --line-porcelain -w -M -- <file>
```

- `-w` يتجاهل التغييرات في المسافات فقط (إعادة التنسيق لا تسرق الملكية).
- `-M` يتتبّع الأسطر المنقولة داخل الملف.
- تُحلَّل المخرجات إلى خريطة `سطر → { sha، بريد المؤلف، اسم المؤلف }`، مع cache لكل ملف.

ثم لكل مخالفة (`attributeRange`):

| نطاق المخالفة | القاعدة |
|---|---|
| سطر واحد (مثل `console.log`) | مؤلف ذلك السطر |
| دالة كاملة أو ملف (نطاق) | **تصويت الأغلبية** — المؤلف صاحب أكبر عدد أسطر حالية داخل النطاق |
| ملف غير مثبَّت في Git | `git blame` يفشل → المخالفة تذهب إلى قسم **«غير منسوبة»** |
| سطر `Not Committed Yet` (sha أصفار) | بلا مؤلف |

بريد المؤلف يُربط بمعرّف المطوّر عبر خريطة مبنية من قائمة المطورين. `.mailmap` يُطبَّق تلقائياً في `git log` و`git blame`، فتبقى الهويات متسقة.

### ٦. حساب النسبة والعرض

[src/scoring/cleanCodeScore.ts](src/scoring/cleanCodeScore.ts)

لكل مطوّر:

```text
النقاط المرجّحة = Σ (كل مخالفة × وزن خطورتها)      low=1، medium=3، high=5، critical=10
الأسطر المنسوبة = الأسطر الحالية التي يملكها في كل الملفات المحلَّلة (من بيانات blame نفسها)
نسبة Clean Code = 100 − (النقاط المرجّحة ÷ الأسطر المنسوبة) × 1000        محصورة بين 0 و100
```

مثال: 45 نقطة على 3,000 سطر → `100 − (45 / 3000) × 1000 = 85%`.

النتيجة تُخزَّن في `ReportStore` ([src/views/treeProviders.ts](src/views/treeProviders.ts)) الذي يدفع التحديثات إلى:

- **الشريط الجانبي:** Dashboard / Developers (قابل للتوسيع لكل مطوّر) / Violations.
- **لوحة Webview** ([src/views/dashboardHtml.ts](src/views/dashboardHtml.ts)): إحصاءات المشروع، بطاقة لكل مطوّر بشريط نسبة، وجدول مخالفات مع بحث نصي وتصفية حسب الخطورة. النقر على صف يرسل رسالة إلى مضيف الإضافة الذي يفتح الملف عند السطر.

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
| `detectUnusedCode` | استيراد / متغيّر / دالة لا يُستخدم أبداً | — |
| `requireClearVariableNames` | اسم مبهم مثل `data1` أو `x` | — |
| `requireErrorHandling` | عملية معرّضة للفشل دون `try` | — |
| `forbidEmptyCatchBlocks` | `catch` / `except` فارغ | — |
| `forbidHardcodedSecrets` | مفتاح API أو كلمة مرور مكتوبة في الكود | — |
| `forbidDebugStatements` | `console.log` / `debugger` / `print` / `breakpoint` | — |
| `requireSingleResponsibility` | صنف بعدد دوال كبير، أو دالة طويلة ومعقّدة معاً | `options.maxMethods` = 10 |
| `requireDocumentationForComplexCode` | تعقيد الدالة ≥ العتبة دون JSDoc / docstring | `options.complexityThreshold` = 15 |

**قواعد تقديرية** — `requireErrorHandling` و`requireSingleResponsibility` و`requireDocumentationForComplexCode` تقريبية بطبيعتها وقد تُنتج إنذارات كاذبة. اخفض خطورتها أو ارفع حدودها إن أزعجت فريقك.

---

## ملف الإعدادات

يُنشأ `.clean-code-tracker.json` في جذر المشروع، ويُرفع إلى Git، ويُطبَّق على الجميع. صيغته:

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

يمكن لكل مطوّر إضافة `.clean-code-tracker.local.json` (نفس الصيغة، القواعد فقط) لتشديد ملاحظاته الشخصية دون المساس بالتقرير الرسمي. أضفه إلى `.gitignore`.

---

## الأوامر

| الأمر | ما يفعله |
|---|---|
| `Clean Code Tracker: Initialize Project` | يكتشف نوع المشروع، يختار قالباً، ينشئ `.clean-code-tracker.json` |
| `Clean Code Tracker: Configure Rules` | يفتح ملف الإعدادات (ويعرض التهيئة إن كان مفقوداً) |
| `Clean Code Tracker: Run Analysis` | يشغّل المسار كاملاً ويفتح Dashboard |
| `Clean Code Tracker: Open Dashboard` | يعيد فتح لوحة Webview |

---

## الأداء

- التحليل **عند الطلب فقط**، مع شريط تقدّم.
- `git blame` يُشغَّل **مرة لكل ملف**، لا مرة لكل سطر، ونتائجه cache.
- `node_modules` والبيئات الافتراضية والمجلدات المولّدة تُستثنى قبل قراءة أي ملف.
- الملفات فوق 1 ميغابايت والامتدادات غير المصدرية تُتخطّى.

---

## حدود يجب توضيحها للفريق

- الإسناد يعكس **آخر تغيير مسجَّل في Git**، وليس دليلاً على من كتب المنطق أولاً. تعديل حرف واحد ينقل ملكية ذلك السطر.
- إعادة تنسيق شاملة (Prettier / Black) قد تنقل ملكية أسطر كثيرة. `-w` يخفّف حالات المسافات فقط، لا كل شيء.
- `git blame` يرى فقط **الحالة الحالية** للأسطر؛ الكود المحذوف لا يُحاسَب عليه أحد.
- نسبة Clean Code **مؤشر إرشادي** لتحسين جودة المشروع، لا حكم مطلق على المطوّر. اعرضها دائماً بجانب تفاصيل المخالفات ومجموعة القواعد المستخدمة.

---

## بنية المشروع

```text
src/
├── extension.ts              التفعيل، الأوامر، مسار Run Analysis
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
    ├── dashboardHtml.ts       باني HTML نقي للـ Webview
    └── dashboardPanel.ts      لوحة Webview + تمرير الرسائل
```

---

## التطوير

```bash
npm install
npm run build       # حزم إلى dist/ عبر esbuild
npm test            # اختبارات الوحدة (node:test)
npm run lint
npm run typecheck
```

اضغط `F5` لتشغيل نافذة Extension Development Host. لبناء حزمة `.vsix`: `npm run package`.

</div>
