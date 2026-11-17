import LensMark from "@/components/Global/Icons/LensMark";
import LanguageSwitcher from "./LanguageSwitcher";
import ThemeToggle from "@/components/Global/ThemeToggle/ThemeToggle";
import type { Translator } from "@/components/Global/RichText/RichText";
import { MARKETPLACE_URL } from "@/lib/constants";

// Nav label key → section anchor. "The problem" opens on the vibe coding section, which leads
// straight into the attribution problem below it.
const SECTIONS = [
  ["problem", "vibe"],
  ["how", "how"],
  ["score", "score"],
  ["usage", "usage"],
  ["stress", "stress-test"],
  ["who", "who"],
  ["roadmap", "roadmap"],
] as const;

type NavbarProps = {
  tr: Translator;
  locale: string;
  /** Path after the locale for the current page (e.g. "/docs/scoring"); "" on the home page. */
  path?: string;
};

export default function Navbar({ tr, locale, path = "" }: NavbarProps) {
  const { t } = tr;
  const onHome = path === "";
  const onDocs = path.startsWith("/docs");
  // On other pages the section links go back to the home page's anchors.
  const home = onHome ? "" : `/${locale}`;
  return (
    <nav className="nav" aria-label={t("nav.aria")}>
      <a className="brand" href={onHome ? "#top" : `/${locale}`} aria-label="CleanLens">
        <LensMark />
        CleanLens
      </a>
      <div className="nav-links">
        {SECTIONS.map(([key, anchor]) => (
          <a key={key} href={`${home}#${anchor}`}>
            {t(`nav.${key}`)}
          </a>
        ))}
      </div>
      <div className="nav-end">
        <div className="nav-tools">
          <ThemeToggle label={t("nav.theme")} />
          <span className="nav-tools-sep" aria-hidden="true" />
          <LanguageSwitcher locale={locale} label={t("nav.language")} path={path} />
        </div>
        <a
          className="btn btn-ghost nav-docs"
          href={`/${locale}/docs`}
          aria-current={onDocs ? "page" : undefined}
          aria-label={t("nav.docs")}
          title={t("nav.docs")}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" />
            <path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
          </svg>
          <span className="nav-docs-label">{t("nav.docs")}</span>
        </a>
        <a className="btn btn-lens nav-cta" href={MARKETPLACE_URL} target="_blank" rel="noopener">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14" />
          </svg>
          {t("nav.install")}
        </a>
      </div>
    </nav>
  );
}
