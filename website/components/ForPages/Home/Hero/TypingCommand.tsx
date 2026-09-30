"use client";
import { useEffect, useState } from "react";
import { INSTALL_COMMAND } from "@/lib/constants";

// Types the install command, pauses, deletes it, and starts again.
export default function TypingCommand() {
  const [count, setCount] = useState(INSTALL_COMMAND.length);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    let step = 1;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      i += step;
      setCount(i);
      let delay = 55 + Math.random() * 50;
      if (i >= INSTALL_COMMAND.length) { step = -1; delay = 2600; }
      else if (i <= 0) { step = 1; delay = 500; }
      else if (step < 0) delay = 22;
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, 400);
    return () => clearTimeout(timer);
  }, []);

  return <span>{INSTALL_COMMAND.slice(0, count)}</span>;
}
