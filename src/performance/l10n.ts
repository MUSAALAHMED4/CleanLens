import * as vscode from "vscode";

/** Languages of the stress-test page and the Performance view; anything else falls back to English. */
export type UiLang = "en" | "ar" | "tr";

/** VS Code's display language ("ar", "tr-TR", "en-us"…) as one the stress test supports. */
export function uiLang(): UiLang {
  const lang = vscode.env.language.toLowerCase().split("-")[0];
  return lang === "ar" || lang === "tr" ? lang : "en";
}

/** The active VS Code theme as the page's light / dark theme. */
export function uiTheme(): "light" | "dark" {
  const kind = vscode.window.activeColorTheme.kind;
  return kind === vscode.ColorThemeKind.Light || kind === vscode.ColorThemeKind.HighContrastLight ? "light" : "dark";
}

/** Adds the language and theme to a URL of the stress-test page. */
export function withUiParams(url: string): string {
  const u = new URL(url);
  u.searchParams.set("lang", uiLang());
  u.searchParams.set("theme", uiTheme());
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

export function s(key: StringKey, values: Record<string, string | number> = {}): string {
  const text: string = STRINGS[key][uiLang()];
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}
