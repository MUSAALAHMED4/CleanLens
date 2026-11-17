# رفع موقع CleanLens على السيرفر

الهدف: تشغيل الموقع على `https://cleanlens.musabit.app` على سيرفر Azure ‏`wasal-server` (العنوان `4.165.135.188`).

الطريقة: الموقع يعمل بـ Node.js على المنفذ `3100` داخل السيرفر، وNginx يوصل الدومين إليه، وCertbot يعطيه شهادة HTTPS مجانية.

> كل الأوامر من الخطوة 3 وما بعدها تُنفَّذ **على السيرفر** بعد الدخول إليه بـ SSH.

---

## الخطوة 1 — إضافة الدومين الفرعي في الـ DNS

في صفحة **DNS'i Yönet** عند مزوّد الدومين، أضف سجلاً جديداً من النموذج في أسفل الصفحة:

| TYPE | HOST | ANSWER | TTL |
|---|---|---|---|
| A | `cleanlens` | `4.165.135.188` | 300 |

ثم اضغط **Kayıt Ekle**.

للتأكد أنه اشتغل (من جهازك):

```bash
dig +short cleanlens.musabit.app
```

إذا ظهر `4.165.135.188` فالسجل يعمل. قد يأخذ من دقائق إلى ساعة.

---

## الخطوة 2 — الدخول إلى السيرفر

ادخل بنفس الطريقة التي تدخل بها عادة (نفس اسم المستخدم والمفتاح):

```bash
ssh اسم_المستخدم@4.165.135.188
```

---

## الخطوة 3 — فحص ما هو مثبّت على السيرفر

```bash
node -v; npm -v; pm2 -v; nginx -v; ls /etc/nginx/sites-enabled
```

تأكد أن المنفذ 3100 غير مستخدم (يجب ألا يطبع شيئاً):

```bash
sudo ss -tlnp | grep ':3100'
```

- إذا لم يكن `nginx` مثبتاً، أو كانت مواقعك الأخرى تعمل بشيء آخر (مثل Caddy أو Docker)، توقف وأرسل لي الناتج، لأن الخطوات ستختلف.
- إذا كان المنفذ 3100 مستخدماً، اختر رقماً آخر (مثل 3200) واستخدمه بدل 3100 في كل الخطوات.

---

## الخطوة 4 — تثبيت Node 22 وPM2 (فقط إذا لم يكونا موجودين)

إذا أظهر `node -v` نسخة أقل من `v20.9` أو رسالة `command not found`:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
```

```bash
sudo apt-get install -y nodejs
```

إذا لم يكن `pm2` مثبتاً:

```bash
sudo npm install -g pm2
```

---

## الخطوة 5 — إضافة ذاكرة Swap (مهمة)

حجم السيرفر `Standard_B2ats_v2` فيه **1 GB ذاكرة فقط**، وبناء Next.js يحتاج أكثر، فقد يتوقف البناء في المنتصف. افحص أولاً:

```bash
free -h
```

إذا كان سطر `Swap` يساوي `0B`، أضف 2 GB:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
```

```bash
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

---

## الخطوة 6 — تنزيل الكود من GitHub

المستودع خاص، لذلك يحتاج السيرفر مفتاح قراءة فقط.

أنشئ المفتاح:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/cleanlens_deploy -N "" -C "cleanlens-server"
```

اعرضه:

```bash
cat ~/.ssh/cleanlens_deploy.pub
```

انسخ السطر الذي يظهر، ثم في GitHub:
مستودع **CleanLens** ← **Settings** ← **Deploy keys** ← **Add deploy key**
الصقه، و**لا** تفعّل خيار **Allow write access**، ثم احفظ.

نزّل المستودع:

```bash
git clone -c core.sshCommand="ssh -i ~/.ssh/cleanlens_deploy" git@github.com:MUSAALAHMED4/CleanLens.git ~/cleanlens
```

في أول مرة سيسألك إن كنت تثق بـ github.com، اكتب `yes`.

---

## الخطوة 7 — بناء الموقع

```bash
cd ~/cleanlens/website && npm ci && npm run build
```

يأخذ بضع دقائق. في النهاية يجب أن يظهر سطر ينتهي بـ `(66/66)` بدون أخطاء.

> البناء يقرأ مجلد `docs/` الموجود في المستودع، لذلك صفحات التوثيق تُبنى تلقائياً.

---

## الخطوة 8 — تشغيل الموقع بشكل دائم بـ PM2

```bash
pm2 start npm --name cleanlens --cwd ~/cleanlens/website -- start -- -p 3100
```

اختبر أنه يعمل:

```bash
curl -I http://localhost:3100/en
```

يجب أن يظهر `HTTP/1.1 200`.

اجعله يعمل تلقائياً بعد إعادة تشغيل السيرفر:

```bash
pm2 save
```

```bash
pm2 startup
```

الأمر الأخير يطبع سطراً يبدأ بـ `sudo env PATH=...` — انسخه وشغّله.

---

## الخطوة 9 — إعداد Nginx للدومين الفرعي

أنشئ ملف الإعداد:

```bash
sudo tee /etc/nginx/sites-available/cleanlens.musabit.app > /dev/null <<'EOF'
server {
    listen 80;
    server_name cleanlens.musabit.app;

    location / {
        proxy_pass http://127.0.0.1:3100;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
EOF
```

فعّله:

```bash
sudo ln -s /etc/nginx/sites-available/cleanlens.musabit.app /etc/nginx/sites-enabled/
```

**افحص الإعداد قبل إعادة التحميل** (حتى لا يتأثر موقعاك الآخران إذا كان هناك خطأ):

```bash
sudo nginx -t
```

إذا ظهر `syntax is ok` و`test is successful`:

```bash
sudo systemctl reload nginx
```

---

## الخطوة 10 — شهادة HTTPS

يجب أن يكون سجل الـ DNS من الخطوة 1 قد اشتغل (أمر `dig` يُظهر العنوان).

```bash
sudo certbot --nginx -d cleanlens.musabit.app
```

إذا لم يكن `certbot` مثبتاً:

```bash
sudo apt-get install -y certbot python3-certbot-nginx
```

عندما يسألك عن تحويل HTTP إلى HTTPS، اختر التحويل (redirect). الشهادة تتجدد تلقائياً بعد ذلك.

---

## الخطوة 11 — التحقق

افتح في المتصفح:

- `https://cleanlens.musabit.app` ← يجب أن يحوّلك إلى `/ar`
- `https://cleanlens.musabit.app/ar/docs` ← صفحة التوثيق

إذا كان يعمل داخل السيرفر ولا يفتح من الخارج: في بوابة Azure ← `wasal-server` ← **Networking (Ağ)**، تأكد أن المنفذين 80 و443 مفتوحان (غالباً مفتوحان لأن موقعيك الآخرين يعملان).

---

## تحديث الموقع لاحقاً

بعد كل `git push` إلى `main`، ادخل إلى السيرفر وشغّل:

```bash
cd ~/cleanlens && git pull && cd website && npm ci && npm run build && pm2 restart cleanlens
```

---

## أوامر مفيدة

| الأمر | ماذا يفعل |
|---|---|
| `pm2 status` | حالة الموقع (يعمل / متوقف) |
| `pm2 logs cleanlens` | سجلات الموقع وأخطاؤه |
| `pm2 restart cleanlens` | إعادة تشغيل الموقع |
| `sudo nginx -t` | فحص إعدادات Nginx |
| `sudo systemctl reload nginx` | إعادة تحميل Nginx بعد أي تعديل |
