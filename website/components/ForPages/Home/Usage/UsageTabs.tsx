"use client";
import { useState, type ReactNode } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

type Tab = { id: string; title: string; panel: ReactNode };

export default function UsageTabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  const [active, setActive] = useState(tabs[0].id);

  const select = (id: string) => {
    setActive(id);
    // Panel heights differ; let pinned sections below recompute their positions.
    requestAnimationFrame(() => ScrollTrigger.refresh());
  };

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
