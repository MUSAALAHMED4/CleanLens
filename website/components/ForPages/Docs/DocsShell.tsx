import Navbar from "@/components/Global/Navbar/Navbar";
import Footer from "@/components/Global/Footer/Footer";
import BackToTop from "@/components/Global/BackToTop/BackToTop";
import type { Translator } from "@/components/Global/RichText/RichText";
import { getDocGroups, getSearchIndex } from "@/lib/docs";
import { dirFor } from "@/app/i18n/settings";
import DocsSidebar from "./DocsSidebar";
import "./docs.css";

type Props = {
  tr: Translator;
  locale: string;
  /** Slug of the doc being read; undefined on the docs home. */
  active?: string;
  children: React.ReactNode;
};

/** Navbar + sidebar + content column shared by every docs page. */
export default async function DocsShell({ tr, locale, active, children }: Props) {
  const { t } = tr;
  const [groups, index] = await Promise.all([getDocGroups(locale), getSearchIndex(locale)]);

  return (
    <div className="page docs-page">
      <Navbar tr={tr} locale={locale} path={active ? `/docs/${active}` : "/docs"} />
      <div className="docs-layout" dir={dirFor(locale)}>
        <DocsSidebar
          locale={locale}
          active={active}
          groups={groups.map((g) => ({
            id: g.id,
            label: t(`docs.groups.${g.id}`),
            docs: g.docs.map(({ slug, number, title }) => ({ slug, number, title })),
          }))}
          index={index}
          labels={{
            search: t("docs.search"),
            noResults: t("docs.noResults"),
            menu: t("docs.menu"),
            docsHome: t("docs.docsHome"),
          }}
        />
        <main className="docs-main">{children}</main>
      </div>
      <Footer tr={tr} />
      <BackToTop label={t("nav.top")} />
    </div>
  );
}
