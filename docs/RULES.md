# قواعد Clean Code Tracker

14 قاعدة، تُضبط في `.clean-code-tracker.json`. كل قاعدة: `enabled` و`severity` (`low` | `medium` | `high` | `critical`)، وبعضها `limit` أو `options`.

| المعرّف | يُبلَّغ عنها عندما | الحد الافتراضي | JS/TS | Python |
|---|---|---|:---:|:---:|
| `maxFunctionLines` | الدالة أطول من الحد | 40 سطراً | ✅ | ✅ |
| `maxFileLines` | الملف أطول من الحد | 400 سطر | ✅ | ✅ |
| `maxParameters` | معاملات الدالة أكثر من الحد | 5 | ✅ | ✅ |
| `maxComplexity` | التعقيد الدوري أكبر من الحد | 10 | ✅ | ✅ (تقريبي) |
| `maxNestingDepth` | تداخل الشروط/الحلقات أعمق من الحد | 4 | ✅ | ✅ (بالمسافة البادئة) |
| `detectDuplicateCode` | كتلة متطابقة تتكرر عبر الملفات | `options.minLines` = 6 | ✅ | ✅ |
| `detectUnusedCode` | استيراد/متغيّر/دالة لا يُستخدم | — | ✅ | ✅ (الاستيراد فقط) |
| `requireClearVariableNames` | اسم مبهم مثل `data1` أو `x` | — | ✅ | ✅ |
| `requireErrorHandling` | عملية معرّضة للفشل دون `try` | — | ✅ (`await`) | ✅ (`open`/`requests`/…) |
| `forbidEmptyCatchBlocks` | `catch`/`except` فارغ | — | ✅ | ✅ (`pass`) |
| `forbidHardcodedSecrets` | مفتاح API أو كلمة مرور في الكود | — | ✅ | ✅ |
| `forbidDebugStatements` | `console.log` / `debugger` / `print` / `breakpoint` | — | ✅ | ✅ |
| `requireSingleResponsibility` | صنف بعدد دوال كبير، أو دالة طويلة ومعقّدة معاً | `options.maxMethods` = 10 | ✅ | ✅ |
| `requireDocumentationForComplexCode` | تعقيد الدالة ≥ العتبة دون JSDoc/docstring | `options.complexityThreshold` = 15 | ✅ | ✅ |

## ملاحظات على الدقة

- **`requireErrorHandling`, `requireSingleResponsibility`, `requireDocumentationForComplexCode`** تقديرية بطبيعتها — قد تُنتج إنذارات كاذبة. عطّلها أو ارفع حدودها إن أزعجت فريقك.
- محلّل **Python** قائم على المسافة البادئة والأنماط النصية (بدون AST كامل). لتحليل أدق لاحقاً يمكن دمج Ruff/Pylint كما في الخطة.
- `detectUnusedCode` في JS/TS بلا معلومات نوع — يرصد الحالات الواضحة فقط (اسم لا يظهر إلا مرة واحدة).
