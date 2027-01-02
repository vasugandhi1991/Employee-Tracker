"use client";
import { useEffect } from "react";
/** Keeps the glint on ordinary buttons under the pointer. One listener for the whole page. */
export default function Glint() {
  useEffect(() => {
    const move = (e: PointerEvent) => { const b = (e.target as Element | null)?.closest?.<HTMLElement>(".btn:not(.metal)"); if (!b) return; const r = b.getBoundingClientRect(); b.style.setProperty("--mx", `${e.clientX - r.x}px`); b.style.setProperty("--my", `${e.clientY - r.y}px`); };
    document.addEventListener("pointermove", move, { passive: true });
    return () => document.removeEventListener("pointermove", move);
  }, []);
  return null;
}
