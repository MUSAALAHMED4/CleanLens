"use client";
import { useEffect, useRef, useState } from "react";
import { FILES, FINDINGS } from "./findings";

type Props = {
  panelTitle: string;
  examples: string;
  hint: string;
  messages: Record<string, string>;
  severities: Record<string, string>;
};

// A Problems-panel style list; clicking a finding "opens" the file in the editor on its exact line,
// the way the extension's dashboard and diagnostics jump to the offending line.
export default function FindingsDemo({ panelTitle, examples, hint, messages, severities }: Props) {
  const [active, setActive] = useState(0);
  const finding = FINDINGS[active];
  const lines = FILES[finding.file];
  const scroller = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const box = scroller.current;
    const row = box?.querySelector<HTMLElement>(`[data-line="${finding.line}"]`);
    if (!box || !row) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollTo({ top: row.offsetTop - box.clientHeight / 3, behavior: reduce ? "auto" : "smooth" });
  }, [finding]);

  return (
    <div className="vibe-demo reveal">
      <div className="glass findings">
        <div className="findings-head">
          <b>{panelTitle}</b>
          <span className="findings-count">{FINDINGS.length}</span>
        </div>
        <p className="findings-examples">{examples}</p>
        <ul>
          {FINDINGS.map((f, i) => (
            <li key={f.id}>
              <button type="button" className="finding" aria-pressed={i === active} onClick={() => setActive(i)}>
                <span className={`sev sev-${f.severity}`}>{severities[f.severity]}</span>
                <span className="finding-msg">{messages[f.id]}</span>
                <span className="finding-loc ltr">
                  {f.file}:<b>{f.line}</b>
                </span>
                <span className="finding-rule ltr">{f.rule}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="findings-hint">{hint}</p>
      </div>

      <div className="vibe-editor" aria-live="polite">
        <div className="vibe-tab ltr">
          <i />
          {finding.file}
          <span>Ln {finding.line}</span>
        </div>
        <pre ref={scroller}>
          {lines.map((text, i) => {
            const n = i + 1;
            const hit = n === finding.line;
            return (
              <div key={`${finding.file}:${n}`} data-line={n} className={hit ? `vl hit sev-line-${finding.severity}` : "vl"}>
                <span className="vn">{n}</span>
                <span className={hit ? "squig" : undefined}>{text || " "}</span>
              </div>
            );
          })}
        </pre>
        <div className={`vibe-hover sev-border-${finding.severity}`}>
          <b className="ltr">{finding.rule}</b> · {messages[finding.id]}
        </div>
      </div>
    </div>
  );
}
