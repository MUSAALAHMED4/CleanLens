import { Trans } from "react-i18next/TransWithoutContext";
import type { i18n as I18n, TFunction } from "i18next";
import { MARKETPLACE_URL } from "@/lib/constants";

// Tags allowed inside translation strings, e.g. "Who <hl>introduced</hl> it".
const components = {
  hl: <span className="hl" />,
  strike: <span className="strike" />,
  kbd: <span className="kbd" />,
  mk: <a href={MARKETPLACE_URL} target="_blank" rel="noopener" className="hl" />,
  code: <code />,
  b: <b />,
  strong: <strong />,
  br: <br />,
};

export type Translator = { t: TFunction; i18n: I18n };

export default function RichText({ tr, k }: { tr: Translator; k: string }) {
  return <Trans t={tr.t} i18n={tr.i18n} i18nKey={k} components={components} />;
}
