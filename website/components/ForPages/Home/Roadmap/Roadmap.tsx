import RichText, { type Translator } from "@/components/Global/RichText/RichText";
import { MARKETPLACE_URL } from "@/lib/constants";
import LoadChart from "./LoadChart";

type Item = { id: string; status: "available" | "progress" | "planned"; icon: React.ReactNode };

const svg = (d: React.ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const ITEMS: Item[] = [
  { id: "profiles", status: "progress", icon: svg(<><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>) },
  { id: "security", status: "planned", icon: svg(<><path d="M12 3l8 3v6c0 5-3.4 8.3-8 9.5C7.4 20.3 4 17 4 12V6z" /><path d="M9 12l2 2 4-4" /></>) },
  { id: "fixes", status: "planned", icon: svg(<><path d="M4 20l10-10M14 4v3M18 6l-2 2M20 10h-3M12.5 8.5l3 3" /></>) },
  { id: "pr", status: "planned", icon: svg(<><circle cx="6" cy="6" r="2.2" /><circle cx="6" cy="18" r="2.2" /><circle cx="18" cy="18" r="2.2" /><path d="M6 8.2v7.6M18 15.8V10a3 3 0 0 0-3-3h-4M13 5l-2 2 2 2" /></>) },
];

const LOAD_POINTS = ["b1", "b2", "b3"] as const;

function Status({ status, label }: { status: Item["status"]; label: string }) {
  return (
    <span className={`rm-status rm-${status}`}>
      <i aria-hidden="true" />
      {label}
    </span>
  );
}

export default function Roadmap({ tr, locale }: { tr: Translator; locale: string }) {
  const { t } = tr;
  return (
    <section className="wrap" id="roadmap">
      <div className="sec-head reveal">
        <span className="eyebrow">{t("eyebrow.roadmap")}</span>
        <h2><RichText tr={tr} k="roadmap.title" /></h2>
        <p className="lead">{t("roadmap.lead")}</p>
      </div>

      <div className="rm-grid">
        <article className="glass rm-card rm-feature reveal">
          <div className="rm-feature-copy">
            <div className="rm-top">
              <span className="rm-icon">
                {svg(<><path d="M4 16a8 8 0 1 1 16 0" /><path d="M12 16l4-5" /><circle cx="12" cy="16" r="1.4" /></>)}
              </span>
              <Status status="available" label={t("roadmap.status.available")} />
            </div>
            <h3>{t("roadmap.load.t")}</h3>
            <p>{t("roadmap.load.d")}</p>
            <ul className="rm-list">
              {LOAD_POINTS.map((b) => <li key={b}>{t(`roadmap.load.${b}`)}</li>)}
            </ul>
            <div className="rm-links">
              <a className="btn btn-lens" href="#stress-test">{t("roadmap.load.try")}</a>
              <a className="btn btn-ghost" href={`/${locale}/docs/stress-testing`}>{t("roadmap.load.guide")}</a>
            </div>
          </div>
          <LoadChart
            users={t("roadmap.chart.users")}
            latency={t("roadmap.chart.latency")}
            limit={t("roadmap.chart.limit")}
            example={t("roadmap.chart.example")}
          />
        </article>

        {ITEMS.map((item) => (
          <article key={item.id} className="rm-card reveal">
            <div className="rm-top">
              <span className="rm-icon">{item.icon}</span>
              <Status status={item.status} label={t(`roadmap.status.${item.status}`)} />
            </div>
            <h3>{t(`roadmap.${item.id}.t`)}</h3>
            <p>{t(`roadmap.${item.id}.d`)}</p>
          </article>
        ))}
      </div>

      <div className="rm-cta reveal">
        <p>{t("roadmap.cta")}</p>
        <a className="btn btn-lens" href={MARKETPLACE_URL} target="_blank" rel="noopener">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14" />
          </svg>
          {t("roadmap.button")}
        </a>
      </div>
      <p className="rm-note">{t("roadmap.note")}</p>
    </section>
  );
}
