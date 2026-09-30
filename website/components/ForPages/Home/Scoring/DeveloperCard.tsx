import RichText, { type Translator } from "@/components/Global/RichText/RichText";

// Sample numbers from the README's example report.
const SAMPLE = { score: 73, duplication: 88, structure: 72, hygiene: 78 };
const RING = 2 * Math.PI * 42;

const STATS = [
  { id: "new", value: "39", color: "var(--smell)" },
  { id: "fixed", value: "12", color: "var(--fixed)" },
  { id: "existing", value: "51", color: "var(--existing)" },
  { id: "lines", value: "3,140" },
  { id: "contribution", value: "42%" },
  { id: "density", value: "37.58" },
];

export default function DeveloperCard({ tr }: { tr: Translator }) {
  const { t } = tr;
  return (
    <div className="glass report reveal" aria-label={t("score.cardLabel")}>
      <div className="report-top">
        <h3>{t("score.cardTitle")}</h3>
        <span className="ex">{t("score.example")}</span>
      </div>
      <div className="gauge">
        <div className="score-ring">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="42" fill="none" style={{ stroke: "var(--track)" }} strokeWidth="9" />
            <circle
              id="ringArc" cx="50" cy="50" r="42" fill="none" style={{ stroke: "var(--lens)" }} strokeWidth="9" strokeLinecap="round"
              strokeDasharray={RING} strokeDashoffset={RING * (1 - SAMPLE.score / 100)} data-full={RING}
            />
          </svg>
          <b><span data-count={SAMPLE.score}>{SAMPLE.score}</span></b>
        </div>
        <div className="subs">
          <span>{t("score.duplication")} <b>{SAMPLE.duplication}</b></span>
          <span>{t("score.structure")} <b>{SAMPLE.structure}</b></span>
          <span>{t("score.hygiene")} <b>{SAMPLE.hygiene}</b></span>
          <span className="conf"><RichText tr={tr} k="score.confidence" /></span>
        </div>
      </div>
      <div className="stats">
        {STATS.map((s) => (
          <div key={s.id}>
            <small>{t(`score.st.${s.id}`)}</small>
            <b style={s.color ? { color: s.color } : undefined}>{s.value}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
