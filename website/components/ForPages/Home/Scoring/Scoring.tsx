import RichText, { type Translator } from "@/components/Global/RichText/RichText";
import DeveloperCard from "./DeveloperCard";

// Category weights from the README: structure 0.45, duplication 0.30, hygiene 0.25.
const WEIGHTS = [
  { id: "structure", weight: 45 },
  { id: "duplication", weight: 30 },
  { id: "hygiene", weight: 25 },
] as const;
const MAX_WEIGHT = 45;

export default function Scoring({ tr }: { tr: Translator }) {
  const { t } = tr;
  return (
    <section className="wrap" id="score">
      <div className="sec-head reveal">
        <span className="eyebrow">{t("eyebrow.scoring")}</span>
        <h2>{t("score.title")}</h2>
        <p className="lead">{t("score.lead")}</p>
      </div>
      <div className="score-grid">
        <div className="glass formula reveal">
          <div className="eq">
            score = 100 · e<sup>−<span className="v">adjustedDensity</span> / <span className="v">scale</span></sup>
          </div>
          <div className="weights" id="weights">
            {WEIGHTS.map((w) => (
              <div className="w-row" key={w.id}>
                <span>{t(`score.${w.id}`)}</span>
                <div className="w-bar"><span style={{ "--w": `${(w.weight / MAX_WEIGHT) * 100}%` } as React.CSSProperties} /></div>
                <b>{w.weight}%</b>
              </div>
            ))}
          </div>
          <ul className="facts">
            {["f1", "f2", "f3", "f4"].map((f) => (
              <li key={f}><span><RichText tr={tr} k={`score.${f}`} /></span></li>
            ))}
          </ul>
        </div>
        <DeveloperCard tr={tr} />
      </div>
    </section>
  );
}
