import type { ReactNode } from "react";

type Line = { code: ReactNode; tag?: string; changed?: boolean };

// A legacy file with four existing smells; the commit only fixes a typo on line 7.
const LINES: Line[] = [
  { code: <><span className="kw">import</span> {"{ db }"} <span className="kw">from</span> <span className="st">&apos;./lib&apos;</span></> },
  { code: <><span className="kw">export async function</span> <span className="fn">handle</span>(req, a, b, c, d, e, f) {"{"}</>, tag: "maxParameters" },
  { code: <>  <span className="kw">const</span> data1 = <span className="kw">await</span> db.<span className="fn">query</span>(req.q)</>, tag: "clearNames" },
  { code: <>  <span className="kw">try</span> {"{"} <span className="fn">save</span>(data1) {"}"} <span className="kw">catch</span> (err) {"{}"}</>, tag: "emptyCatch" },
  { code: <>  console.<span className="fn">log</span>(<span className="st">&apos;debug&apos;</span>, data1)</>, tag: "debugStatement" },
  { code: <>  <span className="cm">{"// ..."}</span></> },
  { code: <>  <span className="kw">return</span> <span className="fn">formatTotal</span>(data1) <span className="cm">{"// was: fromatTotal"}</span></>, tag: "changed", changed: true },
  { code: <>{"}"}</> },
];

export default function LegacyFileSample() {
  return (
    <div className="glass code reveal">
      <div className="code-head"><span>src/orders.js</span><span>commit a41f9c · Layla</span></div>
      <pre>
        {LINES.map((line, i) => (
          <div className={`ln${line.changed ? " changed" : ""}`} key={i}>
            <span className="n">{i + 1}</span>
            <span>{line.code}</span>
            <span>{line.tag && <span className="tag">{line.tag}</span>}</span>
          </div>
        ))}
      </pre>
    </div>
  );
}
