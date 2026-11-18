/**
 * What to tell the user when a stress test ends: why it stopped, in their language.
 * Pure logic (no vscode import) so it can be unit-tested; stressAlerts.ts shows it.
 */

export type AlertLang = "en" | "ar" | "tr";

/** The parts of the test page's /api/job answer the alert needs. */
export interface JobState {
  id: string;
  status: "idle" | "running" | "done" | "failed" | "stopped";
  title?: string;
  report?: string | null;
  ended?: number | null;
  abort?: { why: "auth" | "unreachable" | "loginpage" | "norequests"; code: string; what: string; reason?: string } | null;
  stopped?: { at: number; auth: boolean } | null;
  readiness?: { status: string; target: number; tested: number; healthy: number } | null;
}

export interface StressAlert {
  level: "info" | "warning" | "error";
  text: string;
  report?: string;
}

const T = {
  authAbort: {
    en: "Stress test stopped: the server refused the login ({code}) on {what}. No load was sent. Get a fresh token, or use the username and password login, and start again.",
    ar: "توقف فحص الضغط: السيرفر رفض تسجيل الدخول ({code}) على {what}. لم يُرسل أي ضغط. خذ توكناً جديداً، أو استعمل اسم المستخدم وكلمة المرور، وابدأ من جديد.",
    tr: "Yük testi durdu: sunucu {what} için girişi reddetti ({code}). Hiç yük gönderilmedi. Yeni bir token alın veya kullanıcı adı ve parola ile girişi kullanın ve yeniden başlatın.",
  },
  unreachable: {
    en: "Stress test stopped: the site did not answer (connection refused or timed out). No load was sent. Check the link and that the server is running.",
    ar: "توقف فحص الضغط: الموقع لم يردّ (رُفض الاتصال أو انتهت المهلة). لم يُرسل أي ضغط. تأكد من الرابط وأن السيرفر يعمل.",
    tr: "Yük testi durdu: site yanıt vermedi (bağlantı reddedildi veya zaman aşımı). Hiç yük gönderilmedi. Bağlantıyı ve sunucunun çalıştığını kontrol edin.",
  },
  loginPage: {
    en: "Stress test stopped: the page went to its login screen, so nothing was tested. If the site reads the token from Local Storage, tick that option, or use the username and password login.",
    ar: "توقف فحص الضغط: الصفحة حوّلت إلى شاشة الدخول، فلم يُفحص شيء. إذا كان الموقع يقرأ التوكن من Local Storage فعّل هذا الخيار، أو استعمل اسم المستخدم وكلمة المرور.",
    tr: "Yük testi durdu: sayfa giriş ekranına gitti, hiçbir şey test edilmedi. Site tokeni Local Storage'dan okuyorsa o seçeneği işaretleyin veya kullanıcı adı ve parola ile girişi kullanın.",
  },
  noRequests: {
    en: "Stress test stopped: the page made no data requests to test. Set the API address under More options.",
    ar: "توقف فحص الضغط: الصفحة لم تطلب أي بيانات لتُفحص. اكتب عنوان الـ API في الخيارات الإضافية.",
    tr: "Yük testi durdu: sayfa test edilecek hiç veri isteği yapmadı. Diğer seçeneklerde API adresini girin.",
  },
  levelFailed: {
    en: "Stress test stopped at {n} users: the site failed there (errors or too slow), so the higher levels were skipped.",
    ar: "توقف فحص الضغط عند {n} مستخدم: فشل الموقع هناك (أخطاء أو بطء شديد)، فتُخطّيت المستويات الأعلى.",
    tr: "Yük testi {n} kullanıcıda durdu: site orada başarısız oldu (hata veya aşırı yavaşlık), üst seviyeler atlandı.",
  },
  loginMidTest: {
    en: "Stress test stopped at {n} users: the server started refusing the login (401 / 403), probably an expired token. This is not a capacity result.",
    ar: "توقف فحص الضغط عند {n} مستخدم: بدأ السيرفر يرفض تسجيل الدخول (401 / 403)، غالباً التوكن انتهت صلاحيته. هذه ليست نتيجة عن قدرة الموقع.",
    tr: "Yük testi {n} kullanıcıda durdu: sunucu girişi reddetmeye başladı (401 / 403), muhtemelen token süresi doldu. Bu bir kapasite sonucu değildir.",
  },
  crashed: {
    en: "Stress test stopped with an error. Open the test page and see the technical log.",
    ar: "توقف فحص الضغط بخطأ. افتح صفحة الفحص وانظر السجل التقني.",
    tr: "Yük testi bir hatayla durdu. Test sayfasını açın ve teknik günlüğe bakın.",
  },
  finished: {
    en: "Stress test finished.",
    ar: "انتهى فحص الضغط.",
    tr: "Yük testi bitti.",
  },
  said: {
    en: " The server said: “{msg}”.",
    ar: " ردّ السيرفر: «{msg}».",
    tr: " Sunucunun yanıtı: “{msg}”.",
  },
  verdict: {
    en: "Verdict for {target} users: {verdict}.",
    ar: "الحكم لـ {target} مستخدم: {verdict}.",
    tr: "{target} kullanıcı için karar: {verdict}.",
  },
} as const;

const VERDICT: Record<string, Record<AlertLang, string>> = {
  ready: { en: "ready to publish", ar: "جاهز للنشر", tr: "yayına hazır" },
  ready_tight: { en: "ready, with little headroom", ar: "جاهز، لكن بهامش صغير", tr: "hazır, ama pay az" },
  risky: { en: "risky: it slows down or fails", ar: "فيه خطر: يبطؤ أو يفشل", tr: "riskli: yavaşlıyor veya başarısız oluyor" },
  not_ready: { en: "not ready to publish", ar: "غير جاهز للنشر", tr: "yayına hazır değil" },
  untested: { en: "not tested at that load", ar: "لم يُفحص عند هذا العدد", tr: "bu yükte test edilmedi" },
  auth: { en: "not measured, the login was refused", ar: "لم يُقَس، السيرفر رفض تسجيل الدخول", tr: "ölçülmedi, giriş reddedildi" },
};

function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}

function num(n: number, lang: AlertLang): string {
  return n.toLocaleString(lang === "ar" ? "ar" : lang);
}

/**
 * The alert for a test that has ended, or undefined when there is nothing to say
 * (still running, idle, or stopped by the user's own Stop button).
 */
export function alertFor(job: JobState, lang: AlertLang): StressAlert | undefined {
  if (job.status === "running" || job.status === "idle" || job.status === "stopped") return undefined;
  const report = job.report ?? undefined;
  const rd = job.readiness;
  const verdict = rd && VERDICT[rd.status]
    ? " " + fill(T.verdict[lang], { target: num(rd.target, lang), verdict: VERDICT[rd.status][lang] })
    : "";
  if (job.abort?.why === "auth") {
    const said = job.abort.reason ? fill(T.said[lang], { msg: job.abort.reason }) : "";
    return { level: "warning", text: fill(T.authAbort[lang], { code: job.abort.code || "401 / 403", what: job.abort.what }) + said };
  }
  if (job.abort?.why === "unreachable") return { level: "warning", text: T.unreachable[lang] };
  if (job.abort?.why === "loginpage") return { level: "warning", text: T.loginPage[lang] };
  if (job.abort?.why === "norequests") return { level: "warning", text: T.noRequests[lang] };
  if (job.stopped) {
    const text = fill(job.stopped.auth ? T.loginMidTest[lang] : T.levelFailed[lang], { n: num(job.stopped.at, lang) });
    return { level: "warning", text: job.stopped.auth ? text : text + verdict, report };
  }
  if (rd?.status === "auth") {
    return { level: "warning", text: fill(T.loginMidTest[lang], { n: num(rd.tested, lang) }), report };
  }
  if (job.status === "failed") return { level: "error", text: T.crashed[lang], report };
  const bad = rd && (rd.status === "not_ready" || rd.status === "risky");
  return { level: bad ? "warning" : "info", text: T.finished[lang] + verdict, report };
}
