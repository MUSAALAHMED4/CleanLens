import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslation } from "@/app/i18n";
import DocsShell from "@/components/ForPages/Docs/DocsShell";
import DocArticle from "@/components/ForPages/Docs/DocArticle";
import DocToc from "@/components/ForPages/Docs/DocToc";
import { getDoc, getDocsManifest } from "@/lib/docs";
import { dirFor } from "@/app/i18n/settings";

type Props = { params: Promise<{ locale: string; slug: string }> };

// Only the docs that exist at build time; anything else is a 404.
export const dynamicParams = false;

export async function generateStaticParams() {
  // Slugs are the same in every language (translations share the English file names).
  const docs = await getDocsManifest();
  return docs.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const doc = await getDoc(slug, locale);
  if (!doc) return {};
  return { title: `${doc.title} — CleanLens Docs`, description: doc.description.replace(/<[^>]+>/g, "") };
}

export default async function DocPage({ params }: Props) {
  const { locale, slug } = await params;
  const doc = await getDoc(slug, locale);
  if (!doc) notFound();

  const tr = await getTranslation(locale);
  const { t } = tr;
  const manifest = await getDocsManifest(locale);
  const i = manifest.findIndex((d) => d.slug === slug);
  const prev = manifest[i - 1];
  const next = manifest[i + 1];
  const base = `/${locale}/docs`;
  const uiDir = dirFor(locale);
  const rtl = uiDir === "rtl";
  // Content falls back to English when a translation is missing.
  const contentDir = dirFor(doc.lang);

  return (
    <DocsShell tr={tr} locale={locale} active={slug}>
      <div className="doc-grid">
        <article className="doc" lang={doc.lang} dir={contentDir}>
          <nav className="doc-crumbs" aria-label="Breadcrumb" dir={uiDir}>
            <Link href={base}>{t("docs.docsHome")}</Link>
            <span aria-hidden="true">/</span>
            <span>{t(`docs.groups.${doc.group}`)}</span>
          </nav>
          <header className="doc-head">
            {doc.number && <span className="doc-num">{doc.number}</span>}
            <h1>{doc.title}</h1>
            <p className="doc-summary" dangerouslySetInnerHTML={{ __html: doc.description }} />
            <p className="doc-meta" dir={uiDir}>
              <span>
                {doc.readingMinutes} {t("docs.minRead")}
              </span>
              {doc.headings.length > 0 && (
                <span>
                  {doc.headings.filter((h) => h.depth === 2).length} {t("docs.sections")}
                </span>
              )}
            </p>
          </header>

          <DocArticle html={doc.html} copyLabels={{ copy: t("docs.copy"), copied: t("docs.copied") }} />

          <nav className="doc-pager">
            {prev ? (
              <Link href={`${base}/${prev.slug}`} className="prev">
                <span>{rtl ? "→" : "←"} {t("docs.prev")}</span>
                <b>{prev.title}</b>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link href={`${base}/${next.slug}`} className="next">
                <span>{t("docs.next")} {rtl ? "←" : "→"}</span>
                <b>{next.title}</b>
              </Link>
            )}
          </nav>
        </article>
        <DocToc headings={doc.headings} label={t("docs.onThisPage")} />
      </div>
    </DocsShell>
  );
}
