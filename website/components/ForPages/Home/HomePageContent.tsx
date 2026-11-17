import { getTranslation } from "@/app/i18n";
import Navbar from "@/components/Global/Navbar/Navbar";
import Footer from "@/components/Global/Footer/Footer";
import BackToTop from "@/components/Global/BackToTop/BackToTop";
import type { Translator } from "@/components/Global/RichText/RichText";
import GitGraphScene from "./Scene/GitGraphScene";
import ScrollAnimations from "./Motion/ScrollAnimations";
import Hero from "./Hero/Hero";
import VibeCoding from "./VibeCoding/VibeCoding";
import Problem from "./Problem/Problem";
import Pipeline from "./Pipeline/Pipeline";
import Scoring from "./Scoring/Scoring";
import Rules from "./Rules/Rules";
import Usage from "./Usage/Usage";
import Audience from "./Audience/Audience";
import Privacy from "./Privacy/Privacy";
import Limits from "./Limits/Limits";
import FinalCta from "./FinalCta/FinalCta";
import Roadmap from "./Roadmap/Roadmap";

export default async function HomePageContent({ locale }: { locale: string }) {
  const tr: Translator = await getTranslation(locale);

  return (
    <>
      <GitGraphScene />
      <div className="veil" aria-hidden="true" />
      <div className="page">
        <Navbar tr={tr} locale={locale} />
        <Hero tr={tr} />
        <VibeCoding tr={tr} />
        <Problem tr={tr} />
        <Pipeline tr={tr} />
        <Scoring tr={tr} />
        <Rules tr={tr} />
        <Usage tr={tr} locale={locale} />
        <Audience tr={tr} />
        <Privacy tr={tr} />
        <Limits tr={tr} />
        <Roadmap tr={tr} locale={locale} />
        <FinalCta tr={tr} />
        <Footer tr={tr} />
      </div>
      <BackToTop label={tr.t("nav.top")} />
      <ScrollAnimations />
    </>
  );
}
