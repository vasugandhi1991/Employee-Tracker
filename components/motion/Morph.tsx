"use client";
import { Fragment, useLayoutEffect, useRef, type CSSProperties } from "react";
import { still } from "./gl";

type Was = { text: string; x: Map<string, number>; width: number };
/** Words that turn into other words: letters they share slide to their new place, the rest melt away or in. */
export default function Morph({ children }: { children: string }) {
  const box = useRef<HTMLSpanElement>(null), was = useRef<Was | null>(null), seen: Record<string, number> = {};
  const letters = [...children].map((c) => { const l = c.toLowerCase(); seen[l] = (seen[l] ?? 0) + 1; return { c, k: l + seen[l] }; });
  useLayoutEffect(() => {
    const el = box.current!, spans = [...el.querySelectorAll<HTMLElement>("[data-k]")], old = was.current;
    const now: Was = { text: children, x: new Map(spans.map((s) => [s.dataset.k!, s.offsetLeft])), width: el.offsetWidth };
    was.current = now;
    if (!old || old.text === children || still()) return;
    const ease = "cubic-bezier(.2, .8, .2, 1)", kept = new Set(now.x.keys());
    el.animate([{ width: `${old.width}px` }, { width: `${now.width}px` }], { duration: 380, easing: ease });
    spans.forEach((s, i) => { const from = old.x.get(s.dataset.k!);
      if (from !== undefined) s.animate([{ transform: `translateX(${from - s.offsetLeft}px)` }, { transform: "none" }], { duration: 420, easing: ease });
      else s.animate([{ opacity: 0, filter: "blur(5px)", transform: "translateY(.45em) scale(.7)" }, { opacity: 1, filter: "blur(0)", transform: "none" }], { duration: 320, delay: 50 + i * 14, easing: ease, fill: "backwards" }); });
    for (const [k, x] of old.x) if (!kept.has(k)) { // letters that are no longer in the word
      const ghost = document.createElement("span"); ghost.className = "morph-ghost"; ghost.textContent = k[0]; ghost.style.left = `${x}px`; ghost.ariaHidden = "true"; el.append(ghost);
      const gone = ghost.animate([{ opacity: 1, filter: "blur(0)" }, { opacity: 0, filter: "blur(5px)", transform: "translateY(-.45em) scale(.7)" }], { duration: 200, easing: "ease-in", fill: "forwards" });
      gone.onfinish = gone.oncancel = () => ghost.remove();
    }
  }, [children]);
  return <><span className="sr-only">{children}</span><span ref={box} className="morph" aria-hidden>{letters.map(({ c, k }, i) => <Fragment key={k}><span data-k={k} style={{ "--i": i } as CSSProperties}>{c}</span></Fragment>)}</span></>;
}
