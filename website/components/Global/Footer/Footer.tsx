import type { Translator } from "@/components/Global/RichText/RichText";
import { EXTENSION_ID, EXTENSION_VERSION } from "@/lib/constants";

export default function Footer({ tr }: { tr: Translator }) {
  return (
    <footer>
      <span className="ltr">
        CleanLens · {EXTENSION_ID} · v{EXTENSION_VERSION}
      </span>
      <span>{tr.t("footer.tagline")}</span>
    </footer>
  );
}
