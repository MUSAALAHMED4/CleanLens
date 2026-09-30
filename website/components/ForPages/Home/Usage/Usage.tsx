import RichText, { type Translator } from "@/components/Global/RichText/RichText";
import UsageTabs from "./UsageTabs";

export default function Usage({ tr }: { tr: Translator }) {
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
            <span className="cm">{"// 63 lines ..."}</span>
            {"\n}"}
          </pre>
          <div className="hover"><b>Long function:</b> Function handleRequest has 63 lines (limit 40).</div>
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
        ]}
      />
    </section>
  );
}
