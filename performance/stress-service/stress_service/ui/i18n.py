"""Messages the test page's server sends back, in English (default), Arabic and Turkish.

The page sends its language with every request (the X-Lang header); in CleanLens it is
VS Code's display language.
"""

LANGS = ("en", "ar", "tr")

MESSAGES = {
    # field names used inside other messages
    "f.link": {"en": "The link", "ar": "الرابط", "tr": "Bağlantı"},
    "f.page": {"en": "The page link", "ar": "رابط الصفحة", "tr": "Sayfa bağlantısı"},
    "f.api": {"en": "The API address", "ar": "عنوان الواجهة البرمجية", "tr": "API adresi"},
    "f.site": {"en": "The site address", "ar": "عنوان الموقع", "tr": "Site adresi"},
    "f.loginUrl": {"en": "The login page link", "ar": "رابط صفحة تسجيل الدخول", "tr": "Giriş sayfası bağlantısı"},
    "f.cpus": {"en": "CPU cores", "ar": "أنوية المعالج", "tr": "CPU çekirdekleri"},
    "f.memory": {"en": "Memory", "ar": "الذاكرة", "tr": "Bellek"},
    "f.workers": {"en": "Workers", "ar": "العمّال", "tr": "Worker'lar"},
    "f.threads": {"en": "Threads per worker", "ar": "الخيوط لكل عامل", "tr": "Worker başına thread"},
    # validation
    "bad_url": {
        "en": "{name} is not valid: it must start with http:// or https://",
        "ar": "{name} غير صحيح: يجب أن يبدأ بـ http:// أو https://",
        "tr": "{name} geçerli değil: http:// veya https:// ile başlamalı",
    },
    "bad_levels": {
        "en": "User counts must be numbers separated by commas, like 10,50,100",
        "ar": "أعداد المستخدمين يجب أن تكون أرقاماً مفصولة بفواصل، مثل 10,50,100",
        "tr": "Kullanıcı sayıları virgülle ayrılmış sayılar olmalı, örneğin 10,50,100",
    },
    "no_levels": {
        "en": "Enter at least one user count",
        "ar": "اكتب عدد مستخدمين واحداً على الأقل",
        "tr": "En az bir kullanıcı sayısı girin",
    },
    "confirm_owner": {
        "en": "This test targets a server outside your computer: confirm that you own the site and have permission to test it.",
        "ar": "هذا الفحص على سيرفر خارج جهازك: أكّد أنك تملك الموقع ولديك إذن بفحصه.",
        "tr": "Bu test bilgisayarınızın dışındaki bir sunucuyu hedefliyor: sitenin sahibi olduğunuzu ve test izniniz olduğunu onaylayın.",
    },
    "confirm_find": {
        "en": "“Find the limit” keeps going until the site actually stops: confirm that you accept this, or choose fixed numbers.",
        "ar": "«البحث عن الحد» يستمر حتى يتوقف الموقع فعلاً: أكّد أنك تقبل ذلك، أو اختر أعداداً محددة.",
        "tr": "“Sınırı bul” site gerçekten durana kadar devam eder: bunu kabul ettiğinizi onaylayın veya sabit sayılar seçin.",
    },
    "confirm_many": {
        "en": "More than 1,000 users on a remote server: confirm that you accept the site may stop.",
        "ar": "أكثر من 1000 مستخدم على سيرفر خارجي: أكّد أنك تقبل أن يتوقف الموقع.",
        "tr": "Uzak bir sunucuda 1.000'den fazla kullanıcı: sitenin durabileceğini kabul ettiğinizi onaylayın.",
    },
    "bad_file_type": {
        "en": "Unsupported file type: {name} (allowed: {allowed})",
        "ar": "نوع الملف غير مدعوم: {name} (المسموح: {allowed})",
        "tr": "Desteklenmeyen dosya türü: {name} (izin verilenler: {allowed})",
    },
    "not_number": {"en": "{label}: enter a number", "ar": "{label}: اكتب رقماً", "tr": "{label}: bir sayı girin"},
    "out_of_range": {
        "en": "{label}: between {lo} and {hi}",
        "ar": "{label}: بين {lo} و{hi}",
        "tr": "{label}: {lo} ile {hi} arasında",
    },
    "choose_project": {
        "en": "Choose the project to run with the specs (or add a project first)",
        "ar": "اختر المشروع الذي يُشغَّل بالمواصفات (أو أضف مشروعاً أولاً)",
        "tr": "Özelliklerle çalıştırılacak projeyi seçin (veya önce bir proje ekleyin)",
    },
    "choose_spec": {"en": "Choose the server specs", "ar": "اختر مواصفات السيرفر", "tr": "Sunucu özelliklerini seçin"},
    "spec_cores": {"en": "{cpus} cores · {memory}", "ar": "{cpus} نواة · {memory}", "tr": "{cpus} çekirdek · {memory}"},
    "with_specs": {"en": "{project} with specs {label}", "ar": "{project} بمواصفات {label}", "tr": "{project}, özellikler: {label}"},
    "no_link": {"en": "Enter at least one link", "ar": "اكتب رابطاً واحداً على الأقل", "tr": "En az bir bağlantı girin"},
    "bad_json": {"en": "The data (JSON) is not valid", "ar": "البيانات (JSON) غير صحيحة", "tr": "Veri (JSON) geçerli değil"},
    "bad_scheme": {"en": "Choose a token format from the list", "ar": "اختر صيغة التوكن من القائمة", "tr": "Listeden bir token biçimi seçin"},
    "bad_storage_key": {"en": "The Local Storage key may only use letters, digits, dots, dashes and underscores",
                        "ar": "اسم مفتاح Local Storage يقبل الحروف والأرقام والنقطة والشرطة فقط",
                        "tr": "Local Storage anahtarı yalnızca harf, rakam, nokta, tire ve alt çizgi içerebilir"},
    "page_needs_api": {
        "en": "With server specs: enter the “API address” the page calls (under More options)",
        "ar": "مع مواصفات السيرفر: اكتب «عنوان الواجهة البرمجية» الذي تطلبه الصفحة (في خيارات إضافية)",
        "tr": "Sunucu özellikleriyle: sayfanın çağırdığı “API adresi”ni girin (Ek seçenekler altında)",
    },
    "choose_flow": {
        "en": "Choose a scenario file from your project or from the examples",
        "ar": "اختر ملف سيناريو من مشروعك أو من الأمثلة",
        "tr": "Projenizden veya örneklerden bir senaryo dosyası seçin",
    },
    "not_flow": {
        "en": "{name} is not a scenario file: it needs a steps list, with a url in every step",
        "ar": "{name} ليس ملف سيناريو: يحتاج قائمة steps، وفي كل خطوة url",
        "tr": "{name} bir senaryo dosyası değil: bir steps listesi ve her adımda bir url gerekir",
    },
    "bad_pg_url": {
        "en": "The local database address must start with postgresql:// (e.g. postgresql://user:password@localhost:5432/mydb)",
        "ar": "عنوان قاعدة البيانات المحلية يجب أن يبدأ بـ postgresql:// (مثل postgresql://user:password@localhost:5432/mydb)",
        "tr": "Yerel veritabanı adresi postgresql:// ile başlamalı (ör. postgresql://user:password@localhost:5432/mydb)",
    },
    "login_missing": {
        "en": "Enter the username and the password to log in with",
        "ar": "اكتب اسم المستخدم وكلمة المرور لتسجيل الدخول",
        "tr": "Giriş için kullanıcı adını ve parolayı girin",
    },
    "bad_duration": {
        "en": "Keep the load for 10 seconds to 60 minutes",
        "ar": "مدة الضغط المستمر بين 10 ثوانٍ و60 دقيقة",
        "tr": "Yük süresi 10 saniye ile 60 dakika arasında olmalı",
    },
    "unknown_kind": {"en": "Unknown test type", "ar": "نوع فحص غير معروف", "tr": "Bilinmeyen test türü"},
    "expired": {
        "en": "This page has expired: reload it",
        "ar": "انتهت صلاحية الصفحة: أعد تحميلها",
        "tr": "Bu sayfanın süresi doldu: yeniden yükleyin",
    },
    "file_missing": {"en": "The file does not exist", "ar": "الملف غير موجود", "tr": "Dosya bulunamadı"},
    "outside_project": {
        "en": "Choose a file inside the project open in VS Code",
        "ar": "اختر ملفاً من داخل المشروع المفتوح في VS Code",
        "tr": "VS Code'da açık olan projenin içinden bir dosya seçin",
    },
    "busy": {
        "en": "A test is running now: wait for it or stop it first",
        "ar": "يوجد فحص يعمل الآن: انتظره أو أوقفه أولاً",
        "tr": "Şu anda bir test çalışıyor: bitmesini bekleyin veya önce durdurun",
    },
    "bad_value": {
        "en": "One of the fields has an invalid value",
        "ar": "قيمة غير صحيحة في أحد الحقول",
        "tr": "Alanlardan birinde geçersiz bir değer var",
    },
}


def pick(lang):
    """'ar-EG' → 'ar'; anything unknown → English."""
    lang = (lang or "").lower().split("-")[0]
    return lang if lang in LANGS else "en"


def t(lang, key, **values):
    entry = MESSAGES.get(key)
    if not entry:
        return key
    text = entry.get(pick(lang)) or entry["en"]
    # field-name keys passed as values are translated too
    values = {k: (t(lang, v) if isinstance(v, str) and v in MESSAGES else v) for k, v in values.items()}
    return text.format(**values)
