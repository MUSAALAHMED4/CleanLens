"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/** `anchor`: a URL hash (without #) that selects this tab and scrolls to the tabs, e.g. "stress-test". */
type Tab = { id: string; title: string; panel: ReactNode; anchor?: string };

export default function UsageTabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  const [active, setActive] = useState(tabs[0].id);

  const select = (id: string) => {
    setActive(id);
    // Panel heights differ; let pinned sections below recompute their positions.
    requestAnimationFrame(() => ScrollTrigger.refresh());
  };

  // Links such as the navbar's "#stress-test" open their tab directly.
  useEffect(() => {
    const openFromHash = () => {
      const tab = tabs.find((t) => t.anchor && `#${t.anchor}` === window.location.hash);
      if (!tab) return;
      select(tab.id);
      requestAnimationFrame(() =>
        document.getElementById(`tab-${tab.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })
      );
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className="tabs" role="tablist" aria-label={label}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className="tab"
            role="tab"
            id={`tab-${tab.id}`}
            aria-controls={`panel-${tab.id}`}
            aria-selected={active === tab.id}
            type="button"
            onClick={() => select(tab.id)}
          >
            {tab.title}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`tab-${tab.id}`}
          className="usage-grid"
          hidden={active !== tab.id}
        >
          {tab.panel}
        </div>
      ))}
    </>
  );
}
