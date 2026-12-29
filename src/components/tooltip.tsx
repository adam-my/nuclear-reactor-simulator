"use client";

import { useEffect, useState } from "react";

const MARGIN = 14;

/** One tooltip for the whole page: shows the `data-tip` of whatever is under the mouse. */
export default function Tooltip() {
  const [tip, setTip] = useState<{ target: Element; x: number; y: number } | null>(null);

  useEffect(() => {
    const move = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target.closest("[data-tip]") : null;
      setTip(target && { target, x: e.clientX, y: e.clientY });
    };
    const leave = () => setTip(null);
    window.addEventListener("mousemove", move);
    document.documentElement.addEventListener("mouseleave", leave);
    return () => {
      window.removeEventListener("mousemove", move);
      document.documentElement.removeEventListener("mouseleave", leave);
    };
  }, []);

  // Read on every render, so countdowns and lamp states stay live while hovering.
  const text = tip?.target.isConnected ? tip.target.getAttribute("data-tip") : null;
  if (!tip || !text) return null;

  // Open towards the middle of the window so it never leaves the screen.
  const right = tip.x > window.innerWidth / 2;
  const below = tip.y < window.innerHeight / 2;
  return (
    <div
      role="tooltip"
      className="fixed z-20 pointer-events-none bg-[#ffffe1] text-black border border-black px-2 py-1 text-sm max-w-80 whitespace-pre-line"
      style={{
        [right ? "right" : "left"]: (right ? document.documentElement.clientWidth - tip.x : tip.x) + MARGIN,
        [below ? "top" : "bottom"]: (below ? tip.y : window.innerHeight - tip.y) + MARGIN,
      }}
    >
      {text}
    </div>
  );
}
