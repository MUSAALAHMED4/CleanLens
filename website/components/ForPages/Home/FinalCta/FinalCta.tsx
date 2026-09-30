import type { Translator } from "@/components/Global/RichText/RichText";
import CopyCommandButton from "@/components/Global/CopyCommand/CopyCommandButton";
import { INSTALL_COMMAND, MARKETPLACE_URL } from "@/lib/constants";

export default function FinalCta({ tr }: { tr: Translator }) {
  const { t } = tr;
  return (
    <section className="wrap final" id="install">
      <span className="eyebrow">{t("eyebrow.final")}</span>
      <h2>{t("final.title")}</h2>
      <p className="lead">{t("final.lead")}</p>
      <div className="cta-row">
        <span className="orbit">
          <a className="btn btn-lens btn-xl" href={MARKETPLACE_URL} target="_blank" rel="noopener">
            {t("final.button")}
          </a>
        </span>
        <CopyCommandButton
          className="btn btn-ghost btn-xl"
          okText={t("copy.ok")}
          failText={t("copy.fail")}
          messageClassName="note copy-msg"
        >
          <span className="ltr mono">{INSTALL_COMMAND}</span>
        </CopyCommandButton>
      </div>
    </section>
  );
}
