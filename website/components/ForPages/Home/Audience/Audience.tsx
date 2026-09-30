import type { Translator } from "@/components/Global/RichText/RichText";

const ICON_PROPS = { width: 28, height: 28, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, "aria-hidden": true } as const;

const GROUPS = [
  { id: "leads", icon: <svg {...ICON_PROPS}><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.6-3.4 3-5 6-5s5.4 1.6 6 5" /><path d="M16 5.2a3 3 0 010 5.6M18 15.3c1.6.7 2.6 2.2 3 4.7" /></svg> },
  { id: "teams", icon: <svg {...ICON_PROPS}><path d="M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16" /></svg> },
  { id: "ci", icon: <svg {...ICON_PROPS}><circle cx="6" cy="6" r="2.5" /><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="12" r="2.5" /><path d="M6 8.5v7M8.3 6.8c5 .6 7.7 2.4 7.7 5.2" /></svg> },
  { id: "solo", icon: <svg {...ICON_PROPS}><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8M12 17v4M7 9l2 2-2 2M12 13h4" /></svg> },
  { id: "privacy", icon: <svg {...ICON_PROPS}><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg> },
];

export default function Audience({ tr }: { tr: Translator }) {
  const { t } = tr;
  return (
    <section className="wrap" id="who">
      <div className="sec-head reveal">
        <span className="eyebrow">{t("eyebrow.audience")}</span>
        <h2>{t("who.title")}</h2>
      </div>
      <div className="aud">
        {GROUPS.map((g) => (
          <div className="aud-card reveal" key={g.id}>
            {g.icon}
            <h3>{t(`who.${g.id}.t`)}</h3>
            <p>{t(`who.${g.id}.d`)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
