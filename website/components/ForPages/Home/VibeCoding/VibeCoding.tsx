import RichText, { type Translator } from "@/components/Global/RichText/RichText";
import FindingsDemo from "./FindingsDemo";
import { FINDINGS } from "./findings";

const POINTS = ["p1", "p2", "p3"] as const;
const SEVERITIES = ["critical", "high", "medium", "low"] as const;

export default function VibeCoding({ tr }: { tr: Translator }) {
  const { t } = tr;
  return (
    <section className="wrap" id="vibe">
      <div className="sec-head reveal">
        <span className="eyebrow">{t("eyebrow.vibe")}</span>
        <h2><RichText tr={tr} k="vibe.title" /></h2>
        <p className="lead">{t("vibe.lead")}</p>
      </div>

      <ol className="vibe-points">
        {POINTS.map((p, i) => (
          <li key={p} className="reveal">
            <span className="vibe-num">{i + 1}</span>
            <div>
              <h3>{t(`vibe.${p}.t`)}</h3>
              <p>{t(`vibe.${p}.d`)}</p>
            </div>
          </li>
        ))}
      </ol>

      <FindingsDemo
        panelTitle={t("vibe.panel")}
        examples={t("vibe.examples")}
        hint={t("vibe.hint")}
        messages={Object.fromEntries(FINDINGS.map((f) => [f.id, t(`vibe.f.${f.id}`)]))}
        severities={Object.fromEntries(SEVERITIES.map((s) => [s, t(`vibe.sev.${s}`)]))}
      />
    </section>
  );
}
