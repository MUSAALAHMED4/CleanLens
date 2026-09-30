import type { Metadata } from "next";
import Link from "next/link";
import { getTranslation } from "@/app/i18n";
import DocsShell from "@/components/ForPages/Docs/DocsShell";
import { getDocGroups } from "@/lib/docs";
import { dirFor } from "@/app/i18n/settings";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const { t } = await getTranslation(locale);
  return { title: t("docs.meta"), description: t("docs.lead") };
}

export default async function DocsHome({ params }: Props) {
  const { locale } = await params;
  const tr = await getTranslation(locale);
  const { t } = tr;
  const groups = await getDocGroups(locale);
  const rtl = dirFor(locale) === "rtl";
  const featured = groups.flatMap((g) => g.docs).find((d) => d.featured);
  const base = `/${locale}/docs`;

  return (
    <DocsShell tr={tr} locale={locale}>
      <header className="docs-hero" dir={dirFor(locale)}>
        <span className="eyebrow">{t("docs.eyebrow")}</span>
        <h1>{t("docs.title")}</h1>
        <p className="lead">{t("docs.lead")}</p>
      </header>

      {featured && (
        <Link href={`${base}/${featured.slug}`} className="docs-featured">
          <div>
            <span className="docs-featured-kicker" dir="auto">{t("docs.featured")}</span>
            <h2>
              <span className="num">{featured.number}</span> {featured.title}
            </h2>
            <p dangerouslySetInnerHTML={{ __html: featured.description }} />
          </div>
          <span className="btn btn-lens">
            {t("docs.featuredCta")}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </span>
        </Link>
      )}

      {groups.map((g) => (
        <section key={g.id} className="docs-cat" aria-labelledby={`cat-${g.id}`}>
          <div className="docs-cat-head" dir={dirFor(locale)}>
            <h2 id={`cat-${g.id}`}>{t(`docs.groups.${g.id}`)}</h2>
            <span>
              {g.docs.length} {t("docs.docsCount")}
            </span>
          </div>
          <div className="docs-cards">
            {g.docs.map((d) => (
              <Link key={d.slug} href={`${base}/${d.slug}`} className="docs-card" data-featured={d.featured || undefined}>
                <span className="num">{d.number || "—"}</span>
                <h3>{d.title}</h3>
                <p dangerouslySetInnerHTML={{ __html: d.description }} />
                <span className="docs-card-go">
                  <span>{t("docs.open")}</span>
                  <span aria-hidden="true">{rtl ? "←" : "→"}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </DocsShell>
  );
}
