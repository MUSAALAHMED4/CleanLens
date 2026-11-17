import * as vscode from "vscode";

/** Languages of the stress-test page and the Performance view; anything else falls back to English. */
export type UiLang = "en" | "ar" | "tr";

/** VS Code's display language ("ar", "tr-TR", "en-us"…) as one the stress test supports. */
export function uiLang(): UiLang {
  const lang = vscode.env.language.toLowerCase().split("-")[0];
  return lang === "ar" || lang === "tr" ? lang : "en";
}

const LANG_KEY = "cleanlens.stress.lang";
const THEME_KEY = "cleanlens.stress.theme";

/** The language chosen with the page's language buttons, else VS Code's. */
export function pageLang(prefs: vscode.Memento): UiLang {
  const saved = prefs.get<string>(LANG_KEY);
  return saved === "en" || saved === "ar" || saved === "tr" ? saved : uiLang();
}

/** The theme chosen with the page's theme button; light by default. */
export function pageTheme(prefs: vscode.Memento): "light" | "dark" {
  return prefs.get<string>(THEME_KEY) === "dark" ? "dark" : "light";
}

/** Remembers the page's language / theme buttons across sessions (the page's own port changes every run). */
export async function savePagePrefs(prefs: vscode.Memento, lang: unknown, theme: unknown): Promise<void> {
  if (lang === "en" || lang === "ar" || lang === "tr") await prefs.update(LANG_KEY, lang);
  if (theme === "light" || theme === "dark") await prefs.update(THEME_KEY, theme);
}

/** Adds the language and theme to a URL of the stress-test page. */
export function withUiParams(url: string, prefs: vscode.Memento): string {
  const u = new URL(url);
  u.searchParams.set("lang", pageLang(prefs));
  u.searchParams.set("theme", pageTheme(prefs));
  return u.toString();
}

/** Text of the panel's own "service stopped" screen, which belongs to the (translated) test page. */
const STRINGS = {
  serviceStopped: {
    en: "The stress test service is stopped.",
    ar: "خدمة فحص الضغط متوقفة.",
    tr: "Yük testi servisi durduruldu.",
  },
  startAgain: { en: "Start again", ar: "شغّلها من جديد", tr: "Yeniden başlat" },
} as const;

export type StringKey = keyof typeof STRINGS;

export function s(key: StringKey, values: Record<string, string | number> = {}, lang: UiLang = uiLang()): string {
  const text: string = STRINGS[key][lang];
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}
