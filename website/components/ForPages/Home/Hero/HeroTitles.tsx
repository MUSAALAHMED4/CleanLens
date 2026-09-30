"use client";
import { useState, type ReactNode } from "react";

type State = "active" | "leaving" | "idle";

// Rotating hero headline. The progress bar's CSS animation is the timer: when it ends we advance,
// so hovering (animation-play-state: paused) and hidden tabs pause it for free, and with
// prefers-reduced-motion (animations off) the first headline simply stays.
export default function HeroTitles({ titles, labels }: { titles: ReactNode[]; labels: string[] }) {
  const [index, setIndex] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);

  const go = (next: number) => {
    if (next === index) return;
    setPrev(index);
    setIndex(next);
  };
  const state = (i: number): State => (i === index ? "active" : i === prev ? "leaving" : "idle");

  return (
    <>
      <h1 className="hero-title">
        {titles.map((title, i) => (
          <span key={i} className="ht" data-state={state(i)} aria-hidden={i !== index}>
            {title}
          </span>
        ))}
      </h1>
      <div className="ht-dots">
        {titles.map((_, i) => (
          <button
            key={i}
            type="button"
            className="ht-dot"
            aria-label={labels[i]}
            aria-current={i === index}
            onClick={() => go(i)}
          >
            {i === index && (
              <span key={index} onAnimationEnd={() => go((index + 1) % titles.length)} />
            )}
          </button>
        ))}
      </div>
    </>
  );
}
