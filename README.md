# Clean Code Tracker (CleanLens)

إضافة VS Code مجانية تحلّل مستودع Git محلياً، وتربط مخالفات Clean Code بالمطور صاحب آخر تعديل، وتحسب نسبة جودة تقديرية لكل مطور. جميع عمليات التحليل محلية.

الخطة الكاملة: `Clean_Code_Tracker_Plan.md`.

## الحالة الحالية

**المرحلة الأولى (تأسيس الإضافة) + بداية المرحلة الثانية (تحليل Git):**

- هيكل إضافة TypeScript + esbuild.
- الأوامر الثلاثة مسجّلة (`Initialize Project`, `Configure Rules`, `Run Analysis`).
- شريط جانبي: Dashboard / Developers / Violations.
- `Run Analysis` يستخرج المطورين من `git log`، ويحسب أيام العمل وأول/آخر مساهمة.
- معادلة نسبة Clean Code + أوزان الخطورة.

## التطوير

```bash
npm install
npm run build      # حزم الإضافة إلى dist/
npm test           # اختبارات الوحدة
npm run lint
```

ثم افتح المجلد في VS Code واضغط `F5` لتشغيل نافذة Extension Development Host.

## خارطة الطريق

انظر قسم "مراحل التنفيذ" في ملف الخطة. التالي: المرحلة الثالثة (ملف `.clean-code-tracker.json` وقوالب القواعد).
