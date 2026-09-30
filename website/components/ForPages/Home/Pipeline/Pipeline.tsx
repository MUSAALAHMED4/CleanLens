import RichText, { type Translator } from "@/components/Global/RichText/RichText";

const STEPS = ["s1", "s2", "s3", "s4", "s5"] as const;

export default function Pipeline({ tr }: { tr: Translator }) {
  const { t } = tr;
  return (
    <section id="how">
      <div className="wrap sec-head reveal">
        <span className="eyebrow">{t("eyebrow.pipeline")}</span>
        <h2>{t("how.title")}</h2>
        <p className="lead">{t("how.lead")}</p>
      </div>
      <div className="steps-pin" id="stepsPin">
        <div className="wrap">
          <div className="steps-track" id="stepsTrack">
            {STEPS.map((s, i) => (
              <article className="glass step" key={s}>
                <div className="num">{String(i + 1).padStart(2, "0")}</div>
                <h3>{t(`how.${s}.title`)}</h3>
                <p><RichText tr={tr} k={`how.${s}.text`} /></p>
              </article>
            ))}
          </div>
          <div className="step-rail" aria-hidden="true"><span id="stepRail" /></div>
        </div>
      </div>
    </section>
  );
}
