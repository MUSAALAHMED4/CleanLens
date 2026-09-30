"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Renders a doc's pre-built HTML and adds the interactive bits: copy buttons on
 * code blocks, and client-side navigation for links to other docs.
 */
export default function DocArticle({ html, copyLabels }: { html: string; copyLabels: { copy: string; copied: string } }) {
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((b) => (b.textContent = copyLabels.copy));

    const onClick = async (e: MouseEvent) => {
      const target = e.target as HTMLElement;

      const copyBtn = target.closest<HTMLButtonElement>("[data-copy]");
      if (copyBtn) {
        const code = copyBtn.closest("figure")?.querySelector("pre")?.innerText ?? "";
        try {
          await navigator.clipboard.writeText(code);
          copyBtn.textContent = copyLabels.copied;
          copyBtn.dataset.done = "true";
          setTimeout(() => {
            copyBtn.textContent = copyLabels.copy;
            delete copyBtn.dataset.done;
          }, 1600);
        } catch {
          /* clipboard unavailable (insecure context) — nothing to do */
        }
        return;
      }

      const link = target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      e.preventDefault();
      router.push(url.pathname + url.hash);
    };

    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [html, copyLabels, router]);

  return <div ref={ref} className="doc-body" dangerouslySetInnerHTML={{ __html: html }} />;
}
