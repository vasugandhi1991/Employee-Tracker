"use client";
import { useEffect, useRef, useState } from "react";
import { h, sum } from "@/lib/data";

export type Slice = { id: string; name: string; project: string; target: number; actual: number };
const SLOTS = 8, R = 88, ease = (p: number) => 1 - (1 - p) ** 4;

/** Numbers that glide to their new values. A change midway carries on from wherever they are. */
function useGlide(goal: number[], ms = 700) {
  const [now, setNow] = useState(() => goal.map(() => 0)), at = useRef(now), to = JSON.stringify(goal);
  useEffect(() => {
    const end: number[] = JSON.parse(to), from = end.map((_, i) => at.current[i] ?? 0), start = performance.now();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = requestAnimationFrame(function step(t) {
      const p = still ? 1 : Math.min(1, Math.max(0, (t - start) / ms)), k = ease(p);
      at.current = end.map((x, i) => from[i] + (x - from[i]) * k); setNow(at.current);
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [to, ms]);
  return goal.map((_, i) => now[i] ?? 0);
}

const spot = (turn: number, r: number) => [r * Math.sin(turn * 2 * Math.PI), -r * Math.cos(turn * 2 * Math.PI)].map((x) => x.toFixed(2)).join(" ");
function wedge(from: number, to: number) {
  if (to - from >= 0.9999) return `M0 ${-R}A${R} ${R} 0 1 1 0 ${R}A${R} ${R} 0 1 1 0 ${-R}Z`;
  return `M0 0L${spot(from, R)}A${R} ${R} 0 ${to - from > 0.5 ? 1 : 0} 1 ${spot(to, R)}Z`;
}

/** One pie. Whatever `whole` leaves uncovered stays as the grey disc behind. */
function Pie({ title, values, whole, colours, names, active, onActive, full }: { title: string; values: number[]; whole: number; colours: string[]; names: string[]; active: number | null; onActive: (i: number | null) => void; full?: boolean }) {
  const glide = useGlide([...values.map((v) => (whole > 0 ? v / whole : 0)), sum(values)]), parts = glide.slice(0, -1), total = sum(values);
  const picked = active !== null ? values[active] : undefined;
  return (
    <figure className="pie" data-full={full || undefined}>
      <svg viewBox="-100 -100 200 200" role="img" aria-label={`${title}: ${values.map((v, i) => (v ? `${names[i]} ${h(v)}` : "")).filter(Boolean).join(", ") || "nothing yet"}`}>
        <circle r={R} className="pie-rest" />
        {parts.map((size, i) => { const from = parts.slice(0, i).reduce((a, b) => a + b, 0), mid = from + size / 2;
          return size > 0.0005 && <path key={i} d={wedge(from, Math.min(1, from + size))} fill={colours[i]} data-dim={(active !== null && active !== i) || undefined}
            style={{ transform: active === i && size < 0.999 ? `translate(${spot(mid, 6).split(" ").map((x) => x + "px").join(",")})` : undefined }} onPointerEnter={() => onActive(i)} onPointerLeave={() => onActive(null)} />; })}
        {full && <circle r={95} className="pie-ring draw" pathLength={1} transform="rotate(-90)" />}
      </svg>
      <figcaption>
        <span className="block text-sm text-soft">{title}</span>
        <span className="num block text-3xl leading-tight font-medium tracking-tight">{h(picked ?? (Math.abs(glide.at(-1)! - total) < 0.05 ? total : Math.round(glide.at(-1)! * 10) / 10))}</span>
        <span className="block min-h-5 truncate text-[.8125rem] text-soft">{active !== null ? names[active] : full ? "Target reached" : ""}</span>
      </figcaption>
    </figure>
  );
}

/** The day as two pies side by side: hours expected for each task, and hours entered. Both share one scale, so the actual pie fills up as the day does. */
export default function DayPies({ slices, target }: { slices: Slice[]; target: number }) {
  const [active, setActive] = useState<number | null>(null);
  // Colours follow a task's place in the list, so a task looks the same in both pies whatever its size.
  const shown = slices.length > SLOTS ? [...slices.slice(0, SLOTS - 1), { id: "other", name: `${slices.length - SLOTS + 1} other tasks`, project: "", target: sum(slices.slice(SLOTS - 1).map((x) => x.target)), actual: sum(slices.slice(SLOTS - 1).map((x) => x.actual)) }] : slices;
  const colours = shown.map((x, i) => (x.id === "other" ? "var(--slice-other)" : `var(--slice-${i + 1})`)), names = shown.map((x) => x.name);
  const wanted = sum(shown.map((x) => x.target)), done = sum(shown.map((x) => x.actual)), whole = Math.max(target, wanted), left = sum([target, -done]), extra = sum([wanted, -target]);
  const common = { colours, names, active, onActive: setActive };
  return (
    <section className="card mt-4 p-5 sm:p-6" aria-labelledby="my-day">
      <h2 id="my-day">What my day looks like</h2>
      <p className="num text-sm text-soft">{!whole ? "No hours are expected on this day." : !done ? "Your target for the day. The second pie fills in as you enter hours." : left > 0 ? `${h(done)} entered, ${h(left)} to go.` : left < 0 ? `${h(done)} entered, ${h(-left)} over the day's target.` : "Exactly the day's target."}{target > 0 && wanted > 0 && Math.abs(extra) >= 0.1 && ` The task targets add up to ${h(wanted)}, ${h(Math.abs(extra))} ${extra > 0 ? "more" : "less"} than the day's ${h(target)}.`}</p>
      <div className="mt-5 grid items-center gap-x-8 gap-y-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="grid grid-cols-2 gap-4 sm:gap-8">
          <Pie title="Target" values={shown.map((x) => x.target)} whole={whole} {...common} />
          <Pie title="Actual" values={shown.map((x) => x.actual)} whole={Math.max(whole, done)} full={target > 0 && done >= target} {...common} />
        </div>
        <table className="pie-key num w-full text-sm" onPointerLeave={() => setActive(null)}>
          <thead><tr className="text-[.8125rem] text-soft"><th className="pb-1 text-left font-medium">Task</th><th className="pb-1 pl-3 text-right font-medium">Target</th><th className="pb-1 pl-3 text-right font-medium">Actual</th></tr></thead>
          <tbody>{shown.map((x, i) => <tr key={x.id} data-on={active === i || undefined} onPointerEnter={() => setActive(i)}>
            <td className="py-1.5"><span className="flex items-start gap-2"><i style={{ background: colours[i] }} /><span className="leading-snug">{x.name}{x.project && <span className="text-soft"> {x.project}</span>}</span></span></td>
            <td className="py-1.5 pl-3 text-right text-soft">{h(x.target)}</td><td className="py-1.5 pl-3 text-right font-medium">{h(x.actual)}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}
