import RichText, { type Translator } from "@/components/Global/RichText/RichText";

export default function Limits({ tr }: { tr: Translator }) {
  const { t } = tr;
  return (
    <section className="wrap">
      <div className="sec-head reveal">
        <span className="eyebrow">{t("eyebrow.limits")}</span>
        <h2>{t("limits.title")}</h2>
        <p className="lead">{t("limits.lead")}</p>
      </div>
      <div className="limits reveal">
        {["l1", "l2", "l3", "l4", "l5"].map((l) => (
          <div key={l}>
            <h3>{t(`limits.${l}.t`)}</h3>
            <p><RichText tr={tr} k={`limits.${l}.d`} /></p>
          </div>
        ))}
      </div>
    </section>
  );
}
