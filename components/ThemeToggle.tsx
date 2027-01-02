"use client";
import { useLayoutEffect, useSyncExternalStore } from "react";

type Theme = "light" | "dark";
const root = () => document.documentElement;
const wanted = (): Theme => { let t: string | null = null; try { t = localStorage.getItem("theme"); } catch {} return t === "dark" || t === "light" ? t : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; };
const watch = (f: () => void) => { const o = new MutationObserver(f); o.observe(root(), { attributes: true, attributeFilter: ["data-theme"] }); return () => o.disconnect(); };
const TRAVEL = 28;

/** A drop of sun that crosses the switch and lands as the moon: it crouches, stretches as it flies, squashes where it lands and settles. */
function toss(button: HTMLElement, dark: boolean) {
  const drop = button.querySelector(".sky-drop")!, a = dark ? 0 : TRAVEL, b = dark ? TRAVEL : 0, d = Math.sign(b - a);
  const at = (x: number, sx: number, sy: number, offset: number, easing = "ease-in-out") => ({ transform: `translateX(${x}px) scale(${sx}, ${sy})`, offset, easing });
  drop.animate([at(a, 1, 1, 0), at(a - d, 0.8, 1.14, 0.14, "cubic-bezier(.5, 0, .9, .5)"), at((a + b) / 2, 1.6, 0.7, 0.36, "cubic-bezier(.2, .5, .5, 1)"), at(b + d, 0.72, 1.2, 0.56), at(b - d, 1.14, 0.9, 0.72), at(b, 0.96, 1.04, 0.86), at(b, 1, 1, 1)], { duration: 760 });
  button.animate([{ scale: "1" }, { scale: ".95 1.05", offset: 0.14 }, { scale: "1" , offset: 0.4 }, { scale: "1.06 .94", offset: 0.58 }, { scale: ".985 1.015", offset: 0.76 }, { scale: "1" }], { duration: 760, easing: "ease-in-out" });
}

/** The day and night switch. The new theme spreads out from it behind an ember edge. */
export default function ThemeToggle() {
  const theme = useSyncExternalStore(watch, () => root().dataset.theme, () => undefined);
  useLayoutEffect(() => {
    const sync = () => { root().dataset.theme = wanted(); }, dark = matchMedia("(prefers-color-scheme: dark)");
    sync(); dark.addEventListener("change", sync); addEventListener("storage", sync); // the computer's setting, or a choice made in another tab
    return () => { dark.removeEventListener("change", sync); removeEventListener("storage", sync); };
  }, []);
  const flip = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: Theme = root().dataset.theme === "dark" ? "light" : "dark", el = root(), button = e.currentTarget, b = button.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const apply = () => { el.dataset.theme = next; try { localStorage.setItem("theme", next); } catch {} if (!calm) toss(button, next === "dark"); };
    if (!document.startViewTransition) return apply();
    if (!calm) {
      el.dataset.switching = next;
      for (const [k, v] of [["--x", x], ["--y", y], ["--reach", Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 160]] as const) el.style.setProperty(k, `${v}px`);
    }
    const t = document.startViewTransition(apply); // without the spread, the browser's own short fade
    t.finished.finally(() => { if (el.dataset.switching === next) { delete el.dataset.switching; for (const k of ["--x", "--y", "--reach"]) el.style.removeProperty(k); } });
  };
  return <button type="button" role="switch" className="sky" aria-label="Dark mode" aria-checked={theme === "dark"} title={theme === "dark" ? "Switch to light" : "Switch to dark"} onClick={flip}>
    <span className="sky-view" aria-hidden><span className="sky-night" /><i className="star" /><i className="star" /><i className="star" /><i className="star" />
      <svg className="cloud" width="34" height="16" viewBox="0 0 34 16"><path d="M5 16a5 5 0 0 1 .6-9.9A7.5 7.5 0 0 1 20 5.4 5.6 5.6 0 0 1 28.6 10 3.2 3.2 0 0 1 30 16Z" /></svg></span>
    <span className="sky-drop" aria-hidden><svg width="24" height="24" viewBox="0 0 24 24"><g className="moon"><circle cx="8" cy="9" r="2.6" /><circle cx="15.5" cy="14.5" r="3.2" /><circle cx="15" cy="6.5" r="1.5" /></g></svg></span>
    <span className="ember" aria-hidden />
  </button>;
}
