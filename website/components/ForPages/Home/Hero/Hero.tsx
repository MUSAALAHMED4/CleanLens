import RichText, { type Translator } from "@/components/Global/RichText/RichText";
import LensMark from "@/components/Global/Icons/LensMark";
import CopyCommandButton from "@/components/Global/CopyCommand/CopyCommandButton";
import { EXTENSION_ID, EXTENSION_VERSION, MARKETPLACE_URL } from "@/lib/constants";
import TypingCommand from "./TypingCommand";
import TiltCard from "./TiltCard";
import HeroTitles from "./HeroTitles";

const TITLES = [1, 2, 3, 4, 5, 6] as const;

export default function Hero({ tr }: { tr: Translator }) {
  const { t } = tr;
  return (
    <header className="wrap hero" id="top">
      <div className="hero-copy">
        <span className="eyebrow">{t("eyebrow.hero")}</span>
        <HeroTitles
          titles={TITLES.map((n) => <RichText key={n} tr={tr} k={`hero.title${n}`} />)}
          labels={TITLES.map((n) => t("hero.slide", { n }))}
        />
      </div>

      <div className="hero-side">
        <p className="lead">{t("hero.lead")}</p>
        <div className="hero-meta">
          <span><i className="dot" />{t("hero.local")}</span>
          <span><i className="dot" />{t("hero.noLogin")}</span>
          <span><i className="dot" />{t("hero.stress")}</span>
          <span><i className="dot" />JS · TS · React · Python</span>
        </div>
      </div>

      <div className="install">
        <TiltCard className="palette" id="palette" max={14}>
          <div className="pal-bar"><i /><i /><i /><b>VS Code · Quick Open</b></div>
          <div className="pal-input" aria-label={t("install.inputLabel")}>
            <span className="gt">&gt;</span>
            <TypingCommand />
            <span className="caret" />
          </div>
          <div className="pal-result">
            <div className="pal-icon"><LensMark size={44} /></div>
            <div>
              <div className="pal-name">CleanLens</div>
              <div className="pal-sub">{EXTENSION_ID} · v{EXTENSION_VERSION}</div>
              <div className="pal-tags"><span>Linters</span><span>SCM Providers</span><span>Visualization</span></div>
            </div>
            <div className="pal-actions">
              <a className="btn btn-lens" href={MARKETPLACE_URL} target="_blank" rel="noopener">
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3v12m0 0l-5-5m5 5l5-5M4 21h16" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {t("install.marketplace")}
              </a>
              <CopyCommandButton
                className="btn btn-ghost"
                okText={t("copy.ok")}
                failText={t("copy.fail")}
                messageClassName="pal-hint"
                hint={<RichText tr={tr} k="install.hint" />}
              >
                {t("install.copy")}
              </CopyCommandButton>
            </div>
          </div>
        </TiltCard>
      </div>
    </header>
  );
}
