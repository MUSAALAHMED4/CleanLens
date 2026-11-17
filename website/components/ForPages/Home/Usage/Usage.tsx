import RichText, { type Translator } from "@/components/Global/RichText/RichText";
import UsageTabs from "./UsageTabs";

export default function Usage({ tr, locale }: { tr: Translator; locale: string }) {
  const { t } = tr;

  const vscode = (
    <>
      <div className="glass howto reveal">
        <h3>{t("usage.stepsTitle")}</h3>
        <ol>
          <li><div><strong>{t("usage.s1.t")}</strong><p><RichText tr={tr} k="usage.s1.d" /></p></div></li>
          <li><div><strong>CleanLens: Initialize Project</strong><p><RichText tr={tr} k="usage.s2.d" /></p></div></li>
          <li><div><strong>CleanLens: Run Analysis</strong><p>{t("usage.s3.d")}</p></div></li>
          <li><div><strong>{t("usage.s4.t")}</strong><p><RichText tr={tr} k="usage.s4.d" /></p></div></li>
        </ol>
      </div>
      <div className="glass howto reveal">
        <h3>{t("usage.liveTitle")}</h3>
        <p className="lead" style={{ fontSize: "1rem" }}>{t("usage.liveLead")}</p>
        <div className="editor">
          <pre>
            <span className="kw">function</span> <span className="squig"><span className="fn">handleRequest</span>(req, res)</span> {"{\n  "}
            <span className="cm">{"// 84 lines ..."}</span>
            {"\n}"}
          </pre>
          <div className="hover"><b>Long function:</b> Function handleRequest has 84 lines (limit 60).</div>
        </div>
        <div className="cmdlist">
          <div className="cmd"><code>CleanLens: Configure Rules</code><span>{t("usage.configure")}</span></div>
        </div>
      </div>
    </>
  );

  const cli = (
    <>
      <div className="term">
        <pre>
          {[
            ["c1", "cleanlens"],
            ["c2", "cleanlens ./services/api --preset django --violations"],
            ["c3", "cleanlens --markdown > report.md"],
            ["c4", "cleanlens --json > clean-code.json"],
            ["c5", "cleanlens --fail-on high"],
          ].map(([key, cmd], i) => (
            <span key={key}>
              {i > 0 && "\n"}
              <span className="c"># {t(`cli.${key}`)}</span>
              {"\n"}<span className="p">$</span> {cmd}{"\n"}
            </span>
          ))}
          <span className="o">Developers: 5 · Analyzed commits: 480</span>{"\n"}
          <span className="r">✖ exit 1</span>  <span className="o">violations at or above &quot;high&quot;</span>
        </pre>
      </div>
      <div className="howto glass">
        <h3>{t("cli.ciTitle")}</h3>
        <div className="term">
          <pre>{`# .github/workflows/clean-code.yml
on: [pull_request]
jobs:
  analyze:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npx cleanlens --fail-on critical`}</pre>
        </div>
        <p className="note"><RichText tr={tr} k="cli.ciNote" /></p>
      </div>
    </>
  );

  // Illustrative result rows: users, success, req/s, p95 ms, verdict.
  const sample: [string, string, string, string, "PASS" | "FAIL"][] = [
    ["50", "100%", "48", "310", "PASS"],
    ["100", "100%", "95", "620", "PASS"],
    ["200", "99.5%", "181", "1480", "PASS"],
    ["400", "93.1%", "204", "6900", "FAIL"],
  ];

  const stress = (
    <>
      <div className="glass howto reveal">
        <h3>{t("usage.stress.stepsTitle")}</h3>
        <ol>
          <li><div><strong>{t("usage.stress.s1.t")}</strong><p><RichText tr={tr} k="usage.stress.s1.d" /></p></div></li>
          <li><div><strong>Run a stress test</strong><p><RichText tr={tr} k="usage.stress.s2.d" /></p></div></li>
          <li><div><strong>{t("usage.stress.s3.t")}</strong><p><RichText tr={tr} k="usage.stress.s3.d" /></p></div></li>
          <li><div><strong>{t("usage.stress.s4.t")}</strong><p><RichText tr={tr} k="usage.stress.s4.d" /></p></div></li>
        </ol>
        <p className="note"><RichText tr={tr} k="usage.stress.req" /></p>
      </div>
      <div className="glass howto reveal">
        <h3>{t("usage.stress.resultTitle")}</h3>
        <p className="lead" style={{ fontSize: "1rem" }}>{t("usage.stress.resultLead")}</p>
        <div className="term">
          <pre>
            <span className="c"># {t("usage.stress.example")}</span>
            {"\n"}<span className="o">{"  Users  Success  req/s  p95 ms  Verdict"}</span>
            {sample.map(([users, ok, rps, p95, verdict]) => (
              <span key={users}>
                {"\n"}{users.padStart(7)}  {ok.padStart(7)}  {rps.padStart(5)}  {p95.padStart(6)}  <span className={verdict === "PASS" ? "g" : "r"}>{verdict}</span>
              </span>
            ))}
            {"\n\n"}<span className="g">✔</span> <span className="o">safe limit 200 users · peak 212 req/s</span>
            {"\n"}<span className="r">✖</span> <span className="o">broke at 400 · connections refused</span>
          </pre>
        </div>
        <p className="note"><RichText tr={tr} k="usage.stress.safety" /></p>
        <div>
          <a className="btn btn-ghost" href={`/${locale}/docs/stress-testing`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" />
              <path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
            </svg>
            {t("usage.stress.guide")}
          </a>
        </div>
      </div>
    </>
  );

  return (
    <section className="wrap" id="usage">
      <div className="sec-head reveal">
        <span className="eyebrow">{t("eyebrow.usage")}</span>
        <h2>{t("usage.title")}</h2>
        <p className="lead">{t("usage.lead")}</p>
      </div>
      <UsageTabs
        label={t("usage.tabsLabel")}
        tabs={[
          { id: "vscode", title: "VS Code", panel: vscode },
          { id: "cli", title: t("usage.tabCli"), panel: cli },
          { id: "stress", title: t("usage.tabStress"), panel: stress, anchor: "stress-test" },
        ]}
      />
    </section>
  );
}
