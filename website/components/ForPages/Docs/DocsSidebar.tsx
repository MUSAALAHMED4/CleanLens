"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DocGroupId } from "@/lib/docs";

export type SidebarGroup = {
  id: DocGroupId;
  label: string;
  docs: { slug: string; number: string; title: string }[];
};

export type SidebarSearchEntry = {
  slug: string;
  title: string;
  description: string;
  headings: { id: string; text: string }[];
};

type Result = { key: string; href: string; title: string; context?: string; score: number };

type Props = {
  locale: string;
  active?: string;
  groups: SidebarGroup[];
  index: SidebarSearchEntry[];
  labels: { search: string; noResults: string; menu: string; docsHome: string };
};

const norm = (s: string) => s.toLowerCase();

function search(index: SidebarSearchEntry[], query: string, base: string): Result[] {
  const terms = norm(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  const has = (text: string) => terms.every((t) => norm(text).includes(t));
  const out: Result[] = [];
  for (const doc of index) {
    if (has(doc.title)) out.push({ key: doc.slug, href: `${base}/${doc.slug}`, title: doc.title, score: 0 });
    else if (has(doc.description)) out.push({ key: doc.slug, href: `${base}/${doc.slug}`, title: doc.title, context: doc.description, score: 2 });
    for (const h of doc.headings) {
      if (has(h.text)) out.push({ key: `${doc.slug}#${h.id}`, href: `${base}/${doc.slug}#${h.id}`, title: h.text, context: doc.title, score: 1 });
    }
  }
  return out.sort((a, b) => a.score - b.score).slice(0, 24);
}

export default function DocsSidebar({ locale, active, groups, index, labels }: Props) {
  const base = `/${locale}/docs`;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => search(index, query, base), [index, query, base]);

  // "/" or Ctrl/Cmd+K focuses the search box; Esc closes the mobile drawer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
      if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        setOpen(true);
        inputRef.current?.focus();
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <button type="button" className="docs-menu-btn" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h10" />
        </svg>
        {labels.menu}
      </button>
      {open && <div className="docs-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}

      <aside className="docs-sidebar" data-open={open} aria-label={labels.menu}>
        <div className="docs-search">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={labels.search}
            dir="auto"
            aria-label={labels.search}
          />
          {!query && <kbd aria-hidden="true">/</kbd>}
        </div>

        {query ? (
          <ul className="docs-results">
            {results.length === 0 && <li className="docs-empty">{labels.noResults}</li>}
            {results.map((r) => (
              <li key={r.key}>
                <Link href={r.href} onClick={close}>
                  <span className="r-title">{r.title}</span>
                  {r.context && <span className="r-ctx">{r.context}</span>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <nav className="docs-nav">
            <Link href={base} className="docs-home-link"
              dir="auto" aria-current={active ? undefined : "page"} onClick={close}>
              {labels.docsHome}
            </Link>
            {groups.map((g) => (
              <div key={g.id} className="docs-group">
                <p className="docs-group-label" dir="auto">{g.label}</p>
                <ul>
                  {g.docs.map((d) => (
                    <li key={d.slug}>
                      <Link
                        href={`${base}/${d.slug}`}
                        aria-current={d.slug === active ? "page" : undefined}
                        onClick={close}
                      >
                        {d.number && <span className="num">{d.number}</span>}
                        <span>{d.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        )}
      </aside>
    </>
  );
}
