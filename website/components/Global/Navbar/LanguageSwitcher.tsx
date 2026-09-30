"use client";
import { useEffect, useRef, useState } from "react";
import { languages } from "@/app/i18n/settings";

const LABELS: Record<string, string> = { ar: "العربية", en: "English", tr: "Türkçe" };
const SHORT: Record<string, string> = { ar: "ع", en: "EN", tr: "TR" };

// Plain links (full page load) so the 3D scene and scroll animations rebuild for the new direction.
export default function LanguageSwitcher({ locale, label, path = "" }: { locale: string; label: string; path?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div className="lang-dd" ref={ref}>
      <button
        type="button"
        className="lang-btn"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
        </svg>
        <span className="lang-name" lang={locale}>{LABELS[locale]}</span>
        <span className="lang-short" lang={locale}>{SHORT[locale]}</span>
        <svg className="chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul className="lang-menu">
          {languages.map((lng) => (
            <li key={lng}>
              <a
                className="lng"
                href={`/${lng}${path}`}
                hrefLang={lng}
                lang={lng}
                aria-current={lng === locale ? "page" : undefined}
              >
                <span>{LABELS[lng]}</span>
                {lng === locale && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
