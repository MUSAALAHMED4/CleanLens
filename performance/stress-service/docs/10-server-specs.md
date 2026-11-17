# 10 — الفحص بمواصفات سيرفرك (`./stress server`)

## المشكلة

نتيجة أي فحص تعتمد على **الجهاز الذي يعمل عليه السيرفر**. إذا فحصت على جهازك (8 أنوية، 16 غيغا)، فالأرقام على قدّ جهازك، وليست على قدّ سيرفر الإنتاج (مثلاً نواتان، 4 غيغا).

## الحل

`./stress server` يشغّل المشروع داخل **Docker محدوداً بمواصفات سيرفرك بالضبط**:

- عدد أنوية المعالج، وحجم الذاكرة.
- عدد العمّال والخيوط.
- نوع قاعدة البيانات، ومواصفاتها.

ثم تفحصه كالعادة. فيصير الرقم «كم يتحمل سيرفر بهذه المواصفات»، حتى لو كان جهازك أقوى بكثير.

**وأثناء أي فحص، والسيرفر يعمل:**
- تراقب الخدمة **استهلاك المعالج والذاكرة** للسيرفر ولقاعدة البيانات كل ثانية تقريباً.
- يُضاف إلى التقرير:
  - المواصفات التي جرى عليها الفحص.
  - أقصى معالج وأقصى ذاكرة في كل مستوى.

هكذا تعرف **أي مورد انتهى أولاً**:

| ما تراه في التقرير | المعنى | الحل |
|---|---|---|
| المعالج 100% والذاكرة منخفضة | المعالج هو الحد | أنوية أكثر، أو كود أسرع |
| الذاكرة قريبة من 100% | الذاكرة هي الحد (وقد يُقتل العامل) | ذاكرة أكثر، أو عمّال أقل |
| معالج قاعدة البيانات 100% | قاعدة البيانات هي الحد | فهارس، استعلامات أقل، قاعدة أكبر |
| المعالج والذاكرة منخفضان، والطلبات بطيئة أو مرفوضة | العمّال قليلون (كلهم ينتظرون) | عمّال أو خيوط أكثر |

---

## المتطلبات

- **Docker Desktop** مثبت. الأمر يشغّله تلقائياً إذا كان متوقفاً.
- أقصى ما يعطيه Docker هو حدود Docker Desktop: Settings ← Resources. على هذا الجهاز: 8 أنوية و7.8 غيغا.

---

## ملفات المواصفات

موجودة في `servers/specs/`. لعرضها:
```bash
./stress server specs
```

| الملف | المواصفات |
|---|---|
| `small` | 1 نواة · 1 غيغا · عاملان × خيطان · SQLite |
| `medium` | نواتان · 4 غيغا · 4 عمّال × 4 خيوط · PostgreSQL (نواة، 2 غيغا) |
| `large` | 4 أنوية · 6 غيغا · 6 عمّال × 4 خيوط · PostgreSQL (نواتان، 2 غيغا) |
| `local-dev` | مثل سيرفر الفحص المحلي السابق: 6 عمّال · SQLite |
| `production` | **قالب لسيرفرك الحقيقي — املأه** |

شكل الملف:
```yaml
cpus: 2             # أنوية المعالج للتطبيق
memory: 4g          # ذاكرة التطبيق
workers: 5          # عمّال gunicorn
threads: 4          # خيوط لكل عامل
db: postgres        # sqlite أو postgres
db_cpus: 2          # أنوية قاعدة البيانات
db_memory: 2g       # ذاكرة قاعدة البيانات
```

### كيف تعرف مواصفات سيرفرك الحقيقي؟

على السيرفر نفسه (عبر ssh) شغّل السكربت الموجود في الخدمة:
```bash
bash detect-specs.sh > production.yaml
```
يقرأ عدد الأنوية والذاكرة وعدد عمّال gunicorn ونوع قاعدة البيانات، ويكتبها بنفس الشكل. انسخ الملف إلى `servers/specs/production.yaml`.
أو املأه يدوياً من `nproc` و`free -h` وأمر تشغيل التطبيق (مثل gunicorn) في إعدادات الإنتاج.

---

## الأوامر

### تشغيل السيرفر
```bash
./stress server up myapp --spec production
```
أو بمواصفات مباشرة بدون ملف:
```bash
./stress server up myapp --cpus 2 --memory 4g --workers 5 --threads 4 --db sqlite
```

ماذا يحدث:
1. **يبني صورة المشروع** في أول مرة (دقائق). بعد تعديل الكود أضف `--rebuild`.
2. **قاعدة البيانات:**
   - `sqlite`: ينسخ قاعدة بياناتك المحلية داخل السيرفر. **الأصل لا يُمس**، وكل ما يحدث في الفحص يبقى في النسخة.
   - `postgres`: يشغّل PostgreSQL منفصلاً بمواصفاته. يبدأ **فارغاً**، إلا إذا أعطيته نسخة احتياطية بـ `--db-dump`، أو طلبت نسخة من قاعدتك المحلية بـ `--db-copy-from` (انظر أدناه).
3. **يشغّل** التطبيق محدوداً بالمواصفات على `http://127.0.0.1:8010`. الملفات المرفوعة تُحفظ في مساحة Docker خاصة تُحذف مع السيرفر.

### الحالة والاستهلاك الآن
```bash
./stress server status
```

### أوامر المشروع داخل السيرفر
```bash
./stress server manage myapp migrate
```
```bash
./stress server exec myapp -- ls /data/media
```
مجلد `servers/run/myapp/io` على جهازك هو نفسه `/stress-io` داخل السيرفر، لتمرير الملفات (روابط، Excel).

### السجل
```bash
./stress server logs myapp
```

### الإيقاف وحذف كل شيء
```bash
./stress server down myapp
```
يحذف السيرفر، ونسخة قاعدة البيانات، والملفات المرفوعة. الصورة تبقى لتسريع المرة القادمة.

### كل خيارات `up`

| الخيار | معناه |
|---|---|
| `--spec` | اسم ملف مواصفات، أو مسار ملف `.yaml` |
| `--cpus` / `--memory` | أنوية وذاكرة التطبيق (تتجاوز الملف) |
| `--workers` / `--threads` | العمّال والخيوط |
| `--db sqlite\|postgres` | نوع قاعدة البيانات |
| `--db-cpus` / `--db-memory` | مواصفات PostgreSQL |
| `--db-dump ملف` | استرجاع نسخة PostgreSQL (`pg_dump` بصيغة `.sql` أو `-Fc`) قبل البدء |
| `--db-copy-from` | ابدأ من نسخة من قاعدتك المحلية: عنوان `postgresql://…`، أو `env` (من `$STRESS_PG_SOURCE`)، أو `project` (من `postgres.source` في `server.yaml`). للقراءة فقط |
| `--port` | المنفذ على جهازك (افتراضياً 8010) |
| `--rebuild` | أعد بناء الصورة بعد تعديل الكود |

---

## الفحص بعد التشغيل

أي فحص يعمل كالعادة على `http://127.0.0.1:8010`، والمراقبة تبدأ تلقائياً:
```bash
./stress url http://127.0.0.1:8010/api/items/ --find-limit
```

### مقارنة المواصفات

نفس الفحص على مواصفات مختلفة، لتعرف **هل الترقية تستحق**:
```bash
./stress server up myapp --spec small && ./stress url http://127.0.0.1:8010/api/items/ --find-limit; ./stress server down myapp
```
```bash
./stress server up myapp --spec medium && ./stress url http://127.0.0.1:8010/api/items/ --find-limit; ./stress server down myapp
```
ثم قارن التقريرين: أقصى عدد مستخدمين، وأي مورد امتلأ أولاً.

---

## PostgreSQL والبيانات

مع `--db postgres` تبدأ قاعدة البيانات فارغة (بعد إنشاء الجداول). لفحوص تحتاج بيانات حقيقية:

1. خذ نسخة من سيرفر الاختبار أو الإنتاج، بموافقة المسؤول، فهي بيانات حقيقية:
```bash
pg_dump -Fc -U app app > myapp.dump
```
2. شغّل بها:
```bash
./stress server up myapp --spec medium --db-dump ~/myapp.dump
```

### نسخة من قاعدتك المحلية مباشرة

بدل أخذ نسخة بيدك، تنسخ الأداة قاعدتك المحلية بنفسها (للقراءة فقط، والأصل لا يتغير) وتحذف النسخة بعد استرجاعها:
```bash
STRESS_PG_SOURCE="postgresql://user:password@localhost:5432/mydb" ./stress server up myapp --spec medium --db postgres --db-copy-from env
```
أو اكتب العنوان مرة واحدة في `server.yaml` (يقبل `${PGPASSWORD}` من البيئة) واستعمل `--db-copy-from project`:
```yaml
postgres:
  image: postgres:16          # نفس الإصدار الرئيسي لقاعدتك المحلية
  source: postgresql://user:${PGPASSWORD}@localhost:5432/mydb
```
`localhost` يعني جهازك، والأداة تحوّله تلقائياً حتى يصل إليه Docker. العنوان لا يُطبع في السجل، وكلمة المرور تُخفى من رسائل الخطأ.

بدون PostgreSQL، استعمل `--db sqlite` (نسخة من قاعدتك المحلية)، مع العلم أن SQLite أبطأ في الكتابة المتزامنة من PostgreSQL.

---

## حدود الدقة

- **المعالج والذاكرة:** مطابقة لما تحدده.
- **القرص والشبكة:** سرعة جهازك، وليست سرعة السيرفر. Docker على Mac لا يحدّها، وقرص الـ SSD عادة أسرع من قرص VPS.
- **الأداة نفسها** تعمل على نفس الجهاز وتأخذ من معالجه؛ اترك لها أنوية خارج حد السيرفر (مثلاً سيرفر بنواتين على جهاز بثمانٍ).

لذلك النتيجة **قريبة** من سيرفرك، وليست مطابقة 100%. لأدق رقم: افحص staging بنفس مواصفات الإنتاج ([06](06-environments.md)).

---

## إضافة مشروع آخر

ملف واحد: `servers/projects/<اسم>/server.yaml`، ومعه `Dockerfile`. انسخ القالب الجاهز `servers/projects/example/` وعدّله.

```yaml
name: myshop
context: ~/projects/myshop          # مجلد البناء
dockerfile: Dockerfile               # بجانب هذا الملف (ومعه Dockerfile.dockerignore)
port: 8000                           # منفذ التطبيق داخل الحاوية
api_path: /api
health: /api/health                  # أي رد أقل من 500 = يعمل
command: gunicorn shop.wsgi --bind 0.0.0.0:8000 --workers {workers} --threads {threads}
env:
  SETTINGS: stress
setup:
  - python manage.py migrate --noinput
manage: python manage.py
sqlite: {source: ~/projects/myshop/db.sqlite3, path: /app/db.sqlite3}
postgres:
  image: postgres:16
  env: {DB_HOST: "{db_host}", DB_NAME: shop, DB_USER: shop, DB_PASSWORD: shop}
```
`{workers}` و`{threads}` و`{db_host}` تُملأ من المواصفات. ثم:
```bash
./stress server up myshop --spec medium
```
