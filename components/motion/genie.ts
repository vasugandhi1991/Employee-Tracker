import { useLayoutEffect, type RefObject } from "react";
import { still } from "./gl";

type Box = { left: number; right: number; y: number };
let pressed: { el: Element; at: number } | null = null; // the last button used, which is where a dialog came from
if (typeof document !== "undefined") for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, (e) => { const el = (e.target as Element | null)?.closest?.("button, a"); if (el && !el.closest("dialog")) pressed = { el, at: e.timeStamp }; }, true);

const mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const place = (el: Element | undefined, was: Box): Box => { const r = el?.isConnected ? el.getBoundingClientRect() : null; return r?.width ? { left: r.left, right: r.right, y: r.y + r.height / 2 } : was; };

/** Draws the dialog as thin slices that pour into a button, or back out of it. The edge nearest the button goes first. */
function pour(dialog: HTMLDialogElement, to: Box, out: boolean, done?: () => void) {
  const r = dialog.getBoundingClientRect(), nodes = dialog.querySelectorAll("*").length, count = Math.max(9, Math.min(16, Math.floor(2400 / nodes)));
  const layer = document.createElement("div"), down = to.y > r.y + r.height / 2, cut = r.height / count, steps = 30;
  layer.className = "genie"; layer.popover = "manual"; layer.inert = true; layer.ariaHidden = "true";
  const copy = dialog.cloneNode(true) as HTMLElement, face = document.createElement("div");
  const from = dialog.querySelectorAll<HTMLSelectElement>("select"); copy.querySelectorAll("select").forEach((s, i) => { s.selectedIndex = from[i].selectedIndex; }); // a copy forgets what was chosen
  const typed = dialog.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea"); copy.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea").forEach((x, i) => { x.value = typed[i].value; if (x instanceof HTMLInputElement) { x.checked = (typed[i] as HTMLInputElement).checked; x.removeAttribute("name"); } });
  copy.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id")); copy.querySelectorAll("[autofocus]").forEach((x) => x.removeAttribute("autofocus"));
  face.className = dialog.className.replace(/\bm-auto\b/, ""); face.append(...copy.childNodes);
  Object.assign(face.style, { position: "absolute", left: "0", margin: "0", width: `${r.width}px`, height: `${r.height}px`, maxHeight: "none", overflow: "hidden" });
  // Where each cut between slices is at a moment: every edge runs the same course, a little after the one before it.
  const edge = (j: number, t: number) => { const f = j / count, lead = down ? 1 - f : f, p = ease(Math.min(1, Math.max(0, t * 1.55 - lead * 0.55))); return { y: mix(r.y + f * r.height, to.y, p), left: mix(r.left, to.left, p), right: mix(r.right, to.right, p), p }; };
  const all: Animation[] = [];
  for (let i = 0; i < count; i++) {
    const slice = document.createElement("div"), mine = i === count - 1 ? face : (face.cloneNode(true) as HTMLElement);
    Object.assign(slice.style, { left: `${r.left}px`, top: `${r.y + i * cut}px`, width: `${r.width}px`, height: `${cut + 0.8}px` }); mine.style.top = `${-i * cut}px`;
    slice.append(mine); layer.append(slice);
    // Each slice becomes a trapezoid whose corners are its neighbours' corners, so the outline is one smooth curve.
    const frames = Array.from({ length: steps + 1 }, (_, s) => {
      const a = edge(i, s / steps), b = edge(i + 1, s / steps), w = (a.right - a.left) / Math.max(1, b.right - b.left), x = a.left - r.left, y = a.y - r.y - i * cut, h = cut, below = Math.max(a.y + 0.05, b.y) - r.y - i * cut;
      return { transform: `matrix3d(${(a.right - a.left) / r.width},0,0,0, ${((b.left - r.left) * w - x) / h},${(below * w - y) / h},0,${(w - 1) / h}, 0,0,1,0, ${x},${y},0,1)`, opacity: Math.min(1, Math.max(0, (b.y - a.y) / cut) * 4, (1 - a.p) / 0.08) }; }); // gone once it is too thin to read
    all.push(slice.animate(out ? frames : frames.reverse(), { duration: out ? 420 : 480, easing: "linear", fill: "both" }));
  }
  document.body.append(layer); layer.showPopover();
  const scroll = dialog.scrollTop; if (scroll) layer.querySelectorAll<HTMLElement>(":scope > div > div").forEach((x) => { x.scrollTop = scroll; });
  Promise.allSettled(all.map((a) => a.finished)).then(() => { if (!layer.isConnected) return; done?.(); layer.remove(); });
  return () => layer.remove();
}

/** Opens a dialog out of the button that was pressed, and sends it back there when it closes. */
export function useGenie(ref: RefObject<HTMLDialogElement | null>) {
  useLayoutEffect(() => {
    const d = ref.current!, from = pressed && performance.now() - pressed.at < 1500 ? pressed.el : undefined, middle: Box = { left: innerWidth / 2 - 40, right: innerWidth / 2 + 40, y: innerHeight + 20 }, home = place(from, middle);
    d.showModal(); let stop: (() => void) | undefined;
    if (!still()) { d.dataset.genie = ""; stop = pour(d, home, false, () => { delete d.dataset.genie; }); }
    return () => {
      if (d.dataset.genie !== undefined) stop?.(); // closed before it had finished opening
      else if (!still() && d.open && !document.querySelector(".waves:popover-open")) pour(d, place(from, home), true);
      d.close(); delete d.dataset.genie;
    };
  }, [ref]);
}
