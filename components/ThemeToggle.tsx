"use client";
import { useLayoutEffect, useSyncExternalStore } from "react";

type Theme = "light" | "dark";
const root = () => document.documentElement;
const wanted = (): Theme => { let t: string | null = null; try { t = localStorage.getItem("theme"); } catch {} return t === "dark" || t === "light" ? t : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; };
const watch = (f: () => void) => { const o = new MutationObserver(f); o.observe(root(), { attributes: true, attributeFilter: ["data-theme"] }); return () => o.disconnect(); };

/** Sun and moon. The new theme spreads out from the button behind an ember edge. */
export default function ThemeToggle() {
  const theme = useSyncExternalStore(watch, () => root().dataset.theme, () => undefined);
  useLayoutEffect(() => {
    const sync = () => { root().dataset.theme = wanted(); }, dark = matchMedia("(prefers-color-scheme: dark)");
    sync(); dark.addEventListener("change", sync); addEventListener("storage", sync); // the computer's setting, or a choice made in another tab
    return () => { dark.removeEventListener("change", sync); removeEventListener("storage", sync); };
  }, []);
  const flip = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: Theme = root().dataset.theme === "dark" ? "light" : "dark", el = root(), b = e.currentTarget.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    const apply = () => { el.dataset.theme = next; try { localStorage.setItem("theme", next); } catch {} };
    if (!document.startViewTransition) return apply();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.dataset.switching = next;
      for (const [k, v] of [["--x", x], ["--y", y], ["--reach", Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 160]] as const) el.style.setProperty(k, `${v}px`);
    }
    const t = document.startViewTransition(apply); // without the spread, the browser's own short fade
    t.finished.finally(() => { if (el.dataset.switching === next) { delete el.dataset.switching; for (const k of ["--x", "--y", "--reach"]) el.style.removeProperty(k); } });
  };
  return <button type="button" className="theme" aria-label="Dark mode" aria-pressed={theme === "dark"} title={theme === "dark" ? "Switch to light" : "Switch to dark"} onClick={flip}>
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><mask id="moon"><rect width="24" height="24" fill="#fff" /><circle className="bite" cx="12" cy="12" r="7.5" fill="#000" /></mask>
      <circle className="orb" cx="12" cy="12" r="5" fill="currentColor" mask="url(#moon)" /><g className="rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 1.8v2.4M12 19.8v2.4M1.8 12h2.4M19.8 12h2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7" /></g></svg>
    <span className="ember" aria-hidden />
  </button>;
}
