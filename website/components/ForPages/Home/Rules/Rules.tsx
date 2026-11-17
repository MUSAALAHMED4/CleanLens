import RichText, { type Translator } from "@/components/Global/RichText/RichText";
import TiltCard from "../Hero/TiltCard";

// The 14 rules; `limit` is a numeric default, `limitKey` a translated one.
const RULES: { id: string; limit?: string; limitKey?: boolean }[] = [
  { id: "maxFunctionLines", limitKey: true },
  { id: "maxFileLines", limitKey: true },
  { id: "maxParameters", limit: "6" },
  { id: "maxComplexity", limit: "15" },
  { id: "maxNestingDepth", limit: "5" },
  { id: "detectDuplicateCode", limitKey: true },
  { id: "detectUnusedCode" },
  { id: "requireClearVariableNames" },
  { id: "requireErrorHandling" },
  { id: "forbidEmptyCatchBlocks" },
  { id: "forbidHardcodedSecrets" },
  { id: "forbidDebugStatements" },
  { id: "requireSingleResponsibility", limitKey: true },
  { id: "requireDocumentationForComplexCode", limitKey: true },
];

export default function Rules({ tr }: { tr: Translator }) {
  const { t } = tr;
  return (
    <section className="wrap" id="rules">
      <div className="sec-head reveal">
        <span className="eyebrow">{t("eyebrow.rules")}</span>
        <h2>{t("rules.title")}</h2>
        <p className="lead">{t("rules.lead")}</p>
      </div>
      <div className="rules" id="rulesGrid">
        {RULES.map((r) => (
          <TiltCard className="rule" key={r.id}>
            <span className="id">{r.id}</span>
            <h3>{t(`rules.${r.id}.t`)}</h3>
            <p><RichText tr={tr} k={`rules.${r.id}.d`} /></p>
            {(r.limit || r.limitKey) && <span className="lim">{r.limit ?? t(`rules.${r.id}.lim`)}</span>}
          </TiltCard>
        ))}
      </div>
      <div className="langs reveal">
        <span className="chip"><RichText tr={tr} k="rules.presets" /></span>
        <span className="chip"><b>React</b></span>
        <span className="chip"><b>Python</b></span>
        <span className="chip"><b>Django</b></span>
        <span className="chip"><RichText tr={tr} k="rules.excludes" /></span>
      </div>
    </section>
  );
}
