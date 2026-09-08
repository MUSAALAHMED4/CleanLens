/** كشف الأسرار المكتوبة في الكود — مشترك بين JS وPython. */
const SECRET_NAME = /(pass(word|wd)?|secret|api[_-]?key|access[_-]?key|auth[_-]?token|token|credential|private[_-]?key|client[_-]?secret)/i;
const PLACEHOLDER = /^(|x+|\.+|todo|changeme|your[_-].*|<.*>|\$\{.*\}|example|placeholder|none|null|test)$/i;

const PATTERNS: { re: RegExp; label: string }[] = [
  { re: /AKIA[0-9A-Z]{16}/, label: "مفتاح وصول AWS" },
  { re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, label: "مفتاح خاص" },
  { re: /gh[pousr]_[A-Za-z0-9]{36,}/, label: "رمز GitHub" },
  { re: /xox[baprs]-[A-Za-z0-9-]{10,}/, label: "رمز Slack" },
  { re: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, label: "رمز JWT" },
  { re: /sk-[A-Za-z0-9]{20,}/, label: "مفتاح API" },
];

export function secretInString(raw: string): string | null {
  for (const p of PATTERNS) {
    if (p.re.test(raw)) return p.label;
  }
  return null;
}

/** name = value حيث value نص حرفي (بدون علامات الاقتباس). */
/** يشبه بيانات اعتماد: لا فراغات، طول كافٍ، وفيه حروف وأرقام أو طويل جداً. */
function looksLikeCredential(value: string): boolean {
  const v = value.trim();
  if (v.length < 8 || /\s/.test(v)) return false;
  if (!/^[A-Za-z0-9_\-./+=:@]+$/.test(v)) return false;
  return (/[A-Za-z]/.test(v) && /[0-9]/.test(v)) || v.length >= 20;
}

export function secretAssignment(name: string, value: string): string | null {
  const byPattern = secretInString(value);
  if (byPattern) return byPattern;
  if (
    SECRET_NAME.test(name) &&
    !PLACEHOLDER.test(value.trim()) &&
    looksLikeCredential(value)
  ) {
    return "قيمة حساسة مسندة إلى اسم يوحي بأنه سر";
  }
  return null;
}
