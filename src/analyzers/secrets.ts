/** Detects secrets written in code — shared between JS and Python. */
const SECRET_NAME = /(pass(word|wd)?|secret|api[_-]?key|access[_-]?key|auth[_-]?token|token|credential|private[_-]?key|client[_-]?secret)/i;
const PLACEHOLDER = /^(|x+|\.+|todo|changeme|your[_-].*|<.*>|\$\{.*\}|example|placeholder|none|null|test)$/i;

const PATTERNS: { re: RegExp; label: string }[] = [
  { re: /AKIA[0-9A-Z]{16}/, label: "AWS access key" },
  { re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, label: "private key" },
  { re: /gh[pousr]_[A-Za-z0-9]{36,}/, label: "GitHub token" },
  { re: /xox[baprs]-[A-Za-z0-9-]{10,}/, label: "Slack token" },
  { re: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, label: "JWT" },
  { re: /sk-[A-Za-z0-9]{20,}/, label: "API key" },
];

export function secretInString(raw: string): string | null {
  for (const p of PATTERNS) {
    if (p.re.test(raw)) return p.label;
  }
  return null;
}

/** Looks like a credential: no whitespace, long enough, has letters + digits or is very long. */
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
    return "sensitive value assigned to a secret-looking name";
  }
  return null;
}
