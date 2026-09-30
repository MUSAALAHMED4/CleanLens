import RichText, { type Translator } from "@/components/Global/RichText/RichText";
import LegacyFileSample from "./LegacyFileSample";

const STATUSES = [
  { id: "introduced", color: "var(--smell)" },
  { id: "fixed", color: "var(--fixed)" },
  { id: "existing", color: "var(--existing)" },
  { id: "excluded", color: "var(--excluded)" },
  { id: "unattributed", color: "var(--unattributed)" },
] as const;

export default function Problem({ tr }: { tr: Translator }) {
  const { t } = tr;
  return (
    <section className="wrap" id="problem">
      <div className="sec-head reveal">
        <span className="eyebrow">{t("eyebrow.problem")}</span>
        <h2>{t("problem.title")}</h2>
        <p className="lead"><RichText tr={tr} k="problem.lead" /></p>
      </div>

      <div className="problem-grid">
        <LegacyFileSample />
        <div className="verdicts">
          <div className="glass verdict bad reveal">
            <div className="who">git blame / last-touch</div>
            <div className="big"><span data-count="4">4</span> {t("problem.badUnit")}</div>
            <p>{t("problem.badText")}</p>
          </div>
          <div className="glass verdict good reveal">
            <div className="who">CleanLens</div>
            <div className="big"><span data-count="0">0</span> {t("problem.goodUnit")}</div>
            <p><RichText tr={tr} k="problem.goodText" /></p>
            <small>{t("problem.goodNote")}</small>
          </div>
        </div>
      </div>

      <div className="statuses reveal" aria-label={t("status.aria")}>
        {STATUSES.map((s) => (
          <span className="chip" key={s.id}>
            <i style={{ background: s.color }} />
            <b>{s.id}</b> {t(`status.${s.id}`)}
          </span>
        ))}
      </div>
    </section>
  );
}
