"use client";
import { useState, type ReactNode } from "react";
import { h, nice } from "@/lib/data";
import { share, type Week } from "@/lib/insight";

const short = (d: string) => nice(d).replace(/^\w+,? /, "");

/** Share of target week by week, with the line to reach. One week alone has no direction, so nothing is drawn. */
export default function Trend({ weeks, behind, children, id }: { weeks: Week[]; /** Under this share of target, staying level is not good news. */ behind: number; children?: ReactNode; id?: string }) {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  if (weeks.length < 2) return null;
  const top = Math.max(120, ...weeks.map((w) => Math.min(200, share(w)) + 20)), x = (i: number) => ((i + 0.5) / weeks.length) * 100, y = (w: Week) => 100 - (Math.min(200, share(w)) / top) * 100;
  const done = weeks.filter((w) => !w.now), line = done.map((w, i) => `${x(i)},${y(w)}`).join(" "), goal = 100 - (100 / top) * 100;
  const say = (w: Week) => `${short(w.from)} to ${short(w.to)}: ${h(w.spent)} of ${h(w.target)}, ${share(w)}%${w.missing ? `, ${w.missing} not submitted` : ""}`;
  const last = weeks[weeks.length - 1], prev = weeks[weeks.length - 2], off = share(last) - share(prev);
  return <section id={id} className="card p-5" aria-labelledby={`${id ?? "own"}-trend`}>
    <h2 id={`${id ?? "own"}-trend`}>{Math.abs(off) < 5 ? (last.spent < last.target * behind ? "Still behind" : "Holding steady") : off > 0 ? "Getting better" : "Slipping"}</h2>
    <p className="num text-sm text-soft">{last.now ? "This week so far" : "The latest week"} is at {share(last)}% of target, after {share(prev)}% the week before.{last.missing > 0 && ` ${last.missing} ${last.missing === 1 ? "day" : "days"} not submitted ${last.missing === 1 ? "counts" : "count"} as no hours.`}</p>
    {tip && <p className="tip num" style={{ left: tip.x, top: tip.y }} aria-hidden>{tip.text}</p>}
    <div className="trend num" onPointerLeave={() => setTip(null)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><line x1="0" x2="100" y1={goal} y2={goal} className="trend-goal" />
        {done.length > 1 && <polyline points={line} className="trend-line" />}
        {last.now && <line x1={x(weeks.length - 2)} y1={y(prev)} x2={x(weeks.length - 1)} y2={y(last)} className="trend-line trend-now" />}</svg>
      <span className="trend-mark" style={{ top: `${goal}%` }} aria-hidden>Target</span>
      <ul>{weeks.map((w, i) => <li key={w.from} style={{ left: `${x(i)}%`, width: `${100 / weeks.length}%` }} onPointerEnter={(e) => { const r = e.currentTarget.getBoundingClientRect(), box = e.currentTarget.querySelector("i")!.getBoundingClientRect(); setTip({ text: say(w), x: Math.min(Math.max(r.x + r.width / 2, 150), innerWidth - 150), y: box.y }); }}>
        <i style={{ top: `${y(w)}%` }} data-now={w.now || undefined} />{(i === 0 || i >= weeks.length - 2) && <b style={{ top: `${y(w)}%` }} data-under={(i > 0 && share(weeks[i - 1]) > share(w) && y(w) < 75) || undefined} aria-hidden>{share(w)}%</b>}<span aria-hidden>{w.now ? "This week" : short(w.from)}</span><span className="sr-only">{say(w)}</span></li>)}</ul>
    </div>
    {children}
  </section>;
}
