import type { Translator } from "@/components/Global/RichText/RichText";

export default function Privacy({ tr }: { tr: Translator }) {
  const { t } = tr;
  return (
    <section className="wrap" style={{ paddingBlock: 0 }}>
      <div className="glass privacy reveal">
        <svg className="shield" viewBox="0 0 120 120" aria-hidden="true">
          <defs>
            <linearGradient id="sg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" style={{ stopColor: "var(--lens)" }} />
              <stop offset="1" style={{ stopColor: "color-mix(in srgb, var(--lens) 55%, #3a7f9a)" }} />
            </linearGradient>
          </defs>
          <path d="M60 10l40 14v30c0 26-17 45-40 54-23-9-40-28-40-54V24z" fill="none" stroke="url(#sg)" strokeWidth="3" />
          {/* the extension's own icon inside the shield */}
          <image href="/images/cleanlens-icon.png" x="30" y="30" width="60" height="60" />
        </svg>
        <div>
          <span className="eyebrow">{t("eyebrow.privacy")}</span>
          <h2 style={{ marginTop: 8 }}>{t("privacy.title")}</h2>
          <p className="lead" style={{ marginTop: 12 }}>{t("privacy.lead")}</p>
          <div className="priv-list">
            {["c1", "c2", "c3", "c4"].map((c) => (
              <span className="chip" key={c}>{t(`privacy.${c}`)}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
