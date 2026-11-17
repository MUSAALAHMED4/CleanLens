# 03 — فحص أي صفحة (`./stress page`)

لفحص صفحة كما يستعملها الإنسان فعلاً، خاصة صفحات React/Vue التي تجلب بياناتها بعد التحميل.

```bash
./stress page --page <رابط الصفحة> [خيارات]
```

## كيف يعمل؟

1. **التسجيل:** يفتح الصفحة في متصفح Chrome مخفي (مع تسجيل الدخول إذا أعطيته طريقة الدخول)، وينتظر حتى تهدأ الصفحة، ويسجّل كل طلب بيانات (`fetch` / `XHR`) طلبته الصفحة.
2. **التنظيف:** يحذف الطلبات المكررة (React يكرر بعض الطلبات في وضع التطوير)، ويستبعد طلبات الكتابة (POST/PUT/DELETE) حتى لا يغيّر بياناتك، إلا إذا طلبت ذلك.
3. **الإعادة:** كل مستخدم وهمي يرسل كل الطلبات المسجلة **معاً** كما يفعل المتصفح. المستخدم ناجح إذا نجحت كل طلباته.

الطلبات المسجلة تظهر في الترمنال قبل بدء الفحص، فترى بالضبط ما سيُرسل.

---

## أمثلة

### صفحة عامة (بدون دخول)
```bash
./stress page --page https://example.com/products --levels 50,100,200
```

### وزن الصفحة كاملاً (HTML + سكربتات + صور + خطوط)
مفيد لفحص سيرفر الملفات الثابتة أو الـ CDN:
```bash
./stress page --page https://example.com/ --include-assets --levels 50,100
```

### عدة صفحات في فحص واحد
```bash
./stress page --page https://example.com/ --page https://example.com/products --levels 50,100
```

### تسجيل الدخول بتوكن (Bearer)
```bash
./stress page --page https://app.example.com/dashboard -H "Authorization: Bearer TOKEN" --levels 10,25,50
```
أو من متغير بيئة:
```bash
export STRESS_TOKEN="TOKEN"
```
```bash
./stress page --page https://app.example.com/dashboard --levels 10,25,50
```

### تسجيل الدخول بكوكي الجلسة
```bash
./stress page --page https://app.example.com/dashboard --cookie "sessionid=القيمة" --levels 10,25
```

### تسجيل الدخول عبر localStorage
مواقع كثيرة تحفظ التوكن في تخزين المتصفح:
```bash
./stress page --page https://app.example.com/dashboard --local-storage "accessToken=TOKEN" -H "Authorization: Bearer TOKEN" --levels 10,25
```

### الواجهة البرمجية على نطاق آخر
إذا كانت الصفحة على `app.site.com` والبيانات من `api.site.com`، حدّد أي طلبات تُسجَّل:
```bash
./stress page --page https://app.site.com/dashboard --api https://api.site.com/v1 -H "Authorization: Bearer TOKEN" --levels 10,25
```

### سجّل من مكان وافحص مكاناً آخر
تفتح الصفحة على الإنتاج (طلب واحد فقط من متصفح واحد)، ثم ترسل الضغط إلى نسخة الاختبار:
```bash
./stress page --page https://app.site.com/dashboard --api https://api.site.com/v1 --token PROD_TOKEN --replay-api https://dev.api.site.com/v1 --replay-token DEV_TOKEN --levels 10,25,50
```

### تسجيل الدخول باسم المستخدم وكلمة المرور
المتصفح المخفي يفتح صفحة الدخول ويملأ النموذج ويدخل، ثم يفتح الصفحة المطلوبة. الجلسة التي ينشئها الموقع (الكوكي، أو التوكن الذي يضيفه الـ JavaScript في ترويسة Authorization) يستعملها كل المستخدمين الوهميين. كلمة المرور تُقرأ من متغير البيئة فقط، ولا تُطبع ولا تُحفظ:
```bash
STRESS_LOGIN_PASSWORD='...' ./stress page --page https://app.example.com/dashboard --login-url https://app.example.com/login --login-user test@example.com --levels 10,25
```
الحقول تُكتشف تلقائياً (حقل كلمة المرور، وحقل الاسم أو البريد قبله، وزر الإرسال في نفس النموذج). إن لم تُكتشف حددها: `--login-user-field` و`--login-password-field` و`--login-submit` (محددات CSS). لا يعمل مع التحقق بخطوتين أو CAPTCHA أو الدخول عبر Google / Microsoft.

### احفظ الطلبات وأعد استعمالها
التسجيل مرة واحدة:
```bash
./stress page --page https://app.site.com/dashboard --token TOKEN --save-scenario dashboard.json --record-only
```
ثم الفحص من الملف (بدون متصفح) كلما أردت:
```bash
./stress page --scenario dashboard.json --token TOKEN --levels 10,50,100
```
ملف `dashboard.json` نص عادي، تستطيع حذف طلبات منه أو إضافة طلبات.

### صورة للصفحة المسجلة
للتأكد أن الصفحة فُتحت وأنت مسجّل الدخول (وليست صفحة الدخول):
```bash
./stress page --page https://app.site.com/dashboard --token TOKEN --screenshot --record-only
```

---

## كل الخيارات

### الصفحة والتسجيل

| الخيار | معناه |
|---|---|
| `--page` | رابط الصفحة، يتكرر لأكثر من صفحة |
| `--scenario` | استعمل طلبات محفوظة بدل التسجيل |
| `--save-scenario` | احفظ الطلبات المسجلة في ملف JSON |
| `--record-only` | سجّل فقط بدون فحص |
| `--api` | سجّل فقط الطلبات التي تبدأ بهذا العنوان (افتراضياً: كل طلبات البيانات على أي نطاق) |
| `--include-assets` | سجّل أيضاً الصفحة نفسها والسكربتات والأنماط والصور والخطوط |
| `--include-writes` | أعد أيضاً طلبات الكتابة — **تغيّر بيانات حقيقية!** |
| `--settle` | ثوانٍ إضافية للتسجيل بعد أن تهدأ الصفحة (افتراضياً 2) |
| `--screenshot` | احفظ صورة للصفحة المسجلة |

### تسجيل الدخول

| الخيار | معناه |
|---|---|
| `-H`, `--header` | ترويسة تُرسل في التسجيل والإعادة، مثل `"Authorization: Bearer X"` |
| `--token` | توكن Bearer (أو المتغير `STRESS_TOKEN`) |
| `--cookie` | كوكي `name=value`، يتكرر |
| `--local-storage` | قيمة `key=value` توضع في تخزين المتصفح قبل فتح الصفحة، يتكرر |

### الإعادة على سيرفر آخر

| الخيار | معناه |
|---|---|
| `--replay-api` | أرسل الضغط إلى هذا العنوان بدل `--api` |
| `--replay-token` | توكن السيرفر الآخر (أو المتغير `STRESS_REPLAY_TOKEN`) |

### المستويات

`--levels`، `--find-limit`، `--start-users`، `--max-users`، `--concurrency`، `--ramp`، `--timeout`، `--pause`، `--insecure`، `--out`، `--out-dir`، `--yes` — نفس معناها في [02 — فحص رابط](02-url.md#المستويات-والتوقيت-مشتركة-مع-flow).

---

## انتبه

- **إذا ظهر «the page redirected to a login page»:** طريقة الدخول لم تعمل؛ الطلبات المسجلة ستكون لصفحة الدخول. جرّب `--screenshot --record-only` لترى ما فتحه المتصفح.
- **إذا ظهر «0 requests recorded»:** الصفحة لم تطلب بيانات، أو `--api` لا يطابق عنوان الطلبات. جرّب بدون `--api`.
- **صفحة فيها تحديث دوري (polling):** قد لا «تهدأ» أبداً؛ الأداة تكمل بما سجّلته بعد مهلة.
