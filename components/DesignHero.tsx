"use client";
import { createContext, useContext } from "react";
import { addDays, h, key, nice, range, sum, targetOn, taskSummary, type State } from "@/lib/data";
import { Meter } from "./Director";
import SideArt from "./SideArt";
import { gap, Missing, pct, type PersonRow } from "./Performance";

export const DESIGNS = [{ id: "a", name: "Studio" }, { id: "f", name: "Flame" }, { id: "g", name: "Flame Pro" }, { id: "d", name: "Doodle" }, { id: "e", name: "Pop" }, { id: "b", name: "Ember" }, { id: "c", name: "Daylight" }] as const;
export type Design = (typeof DESIGNS)[number]["id"];
export const DesignContext = createContext<Design>("a");

type Props = { state: State; people: PersonRow[]; title: string; onOpen: (id: string) => void; dates: string[]; today: string; project: string };
const DEPT: Record<string, string> = { pidilite: "#f472ad", design: "#7195f0", tech: "#75f0c2" }; // panel colours from the website
const single = (d: string) => String(Number(d.slice(8)));
const dayLetter = (d: string) => nice(d).slice(0, 2);

/** Top of the team overview, laid out differently in each design. */
export function TeamHero(p: Props) {
  const design = useContext(DesignContext);
  const spent = sum(p.people.map((x) => x.spent)), target = sum(p.people.map((x) => x.target));
  return design === "b" ? <Ember {...p} spent={spent} target={target} /> : design === "c" ? <Daylight {...p} spent={spent} target={target} /> : <Studio {...p} spent={spent} target={target} design={design} />;
}
type Hero = Props & { spent: number; target: number };

/** Hours for each person and day. Short periods show the last 14 days, so there is always a pattern to see. */
function daily({ state, people, dates, today, project }: Props) {
  const to = dates[dates.length - 1], span = dates.length < 10 ? range(addDays(to, -13), to) : dates;
  return span.map((d) => ({ d, cells: people.map(({ e }) => {
    const rows = taskSummary(state, e.id, [d], today).filter((r) => !project || r.task.project === project), day = state.days[key(e.id, d)];
    const spent = sum(rows.map((r) => r.spent)), target = rows.reduce((t, r) => t + r.target, 0);
    const note = day?.submitted ? (day.type === "Working" ? "" : day.type) : targetOn(state, e.id, d) === 0 ? "Off" : d === today ? "Not submitted yet" : "Missing";
    return { e, spent, target, note };
  }) }));
}

function Studio(p: Hero & { design: Design }) {
  const { state, people, title, onOpen, spent, target, design } = p, original = design === "a";
  const max = Math.max(1, ...people.flatMap((x) => [x.spent, x.target]));
  return <>
    <div className="studio-hero mb-6 flex items-end justify-between gap-8">
      <div><p className="pen">{title}</p><h1 className="hero-title">Team <span className="swoosh">overview</span></h1></div>
      <p className="text-right text-sm text-soft"><strong className="block text-4xl font-medium tracking-tight text-ink">{h(spent)}</strong>of {h(target)} target, {gap(spent, target).toLowerCase()}</p>
    </div>
    <div className="mb-8 grid grid-cols-3 gap-4">{people.map((x, i) => <button key={x.e.id} onClick={() => onOpen(x.e.id)} className={`card person-card grid cursor-pointer overflow-hidden text-left ${original || design === "g" ? "grid-cols-[5rem_1fr]" : "grid-cols-[6rem_1fr]"}`}>
      {original ? <span className="relative grid place-items-center overflow-hidden border-r-2 border-ink text-3xl font-medium text-[#141414]" style={{ background: DEPT[x.e.dept] }} aria-hidden>
        <svg viewBox="0 0 80 130" preserveAspectRatio="none" className="absolute inset-0 size-full"><path d="M-10 60C30 20 80 10 62 -10M62 -10C10 60 10 120 45 118S70 40 30 45-5 95-10 140" fill="none" stroke="#fff" strokeOpacity=".38" strokeWidth="13" strokeLinecap="round" /></svg>
        <span className="relative">{x.e.name[0]}</span></span>
        : <span className={`relative overflow-hidden ${design === "g" ? "" : "border-r-2 border-ink"}`}><SideArt design={design} dept={x.e.dept} letter={x.e.name[0]} index={i} /></span>}
      <span className="block p-3.5"><span className="flex items-baseline justify-between gap-2"><strong className="text-base font-medium">{x.e.name}</strong><strong className="text-base font-medium">{pct(x.spent, x.target)}</strong></span>
        <span className="mb-2 block text-xs text-soft">{state.depts.find((d) => d.id === x.e.dept)!.name}</span>
        <Meter logged={x.spent} target={x.target} max={max} />
        <span className="mt-2 block text-xs">{gap(x.spent, x.target)}{x.missing.length > 0 && <>. <span className="font-medium text-bad">Missing: {x.missing.length > 2 ? `${x.missing.length} days` : x.missing.map(nice).join("; ")}</span></>}</span></span>
    </button>)}</div>
    {!original && <section className="card mb-8 p-5"><DayGrid {...p} /></section>}
  </>;
}

function Ember(p: Hero) {
  const { people, title, onOpen, spent, target, state } = p, days = daily(p);
  const cols = days.map((x) => ({ d: x.d, spent: sum(x.cells.map((c) => c.spent)), target: x.cells.reduce((t, c) => t + c.target, 0) }));
  const top = Math.max(1, ...cols.flatMap((c) => [c.spent, c.target])), max = Math.max(1, ...people.flatMap((x) => [x.spent, x.target]));
  return <>
    <section className="card mb-6 grid grid-cols-[15rem_1fr] gap-8 p-6">
      <div className="flex flex-col"><h1 className="text-lg font-medium">Team overview</h1><p className="text-sm text-soft">{title}</p>
        <p className="mt-auto pt-6 text-7xl font-medium tracking-tighter text-brand">{pct(spent, target)}</p>
        <p className="mt-2 text-sm"><strong>{h(spent)}</strong> of {h(target)} target</p><p className="text-sm text-soft">{gap(spent, target)}</p></div>
      <figure><figcaption className="mb-4 flex justify-between gap-4 text-sm text-soft"><span>Team hours a day, {nice(cols[0].d)} to {nice(cols[cols.length - 1].d)}</span><span className="flex items-center gap-2"><i className="h-0.5 w-4 bg-ink" />Target</span></figcaption>
        <div className="flex h-44 gap-1.5">{cols.map((c) => <div key={c.d} className="flex min-w-0 flex-1 flex-col" title={`${nice(c.d)}: ${h(c.spent)} of ${h(Math.round(c.target * 4) / 4)}`}>
          <div className="relative grow border-b border-line"><div className="column absolute inset-x-0 bottom-0 rounded-t" style={{ height: `${(c.spent / top) * 100}%` }} />
            {c.target > 0 && <div className="absolute inset-x-0 h-0.5 bg-ink" style={{ bottom: `calc(${(c.target / top) * 100}% - 1px)` }} />}</div>
          <span className="pt-1.5 text-center text-xs text-soft">{single(c.d)}</span></div>)}</div></figure>
    </section>
    <div className="card mb-6"><table className="w-full">
      <thead><tr><th className="th">Employee</th><th className="th w-2/5">Achieved against target</th><th className="th">Achieved</th><th className="th">Difference</th><th className="th">Days not submitted</th></tr></thead>
      <tbody>{people.map((x) => <tr key={x.e.id}>
        <td className="td"><button className="flex cursor-pointer items-center gap-3 text-left" onClick={() => onOpen(x.e.id)}><span className="avatar" aria-hidden>{x.e.name[0]}</span><span><span className="block font-medium hover:underline">{x.e.name}</span><span className="text-xs text-soft">{state.depts.find((d) => d.id === x.e.dept)!.name}</span></span></button></td>
        <td className="td"><Meter logged={x.spent} target={x.target} max={max} /></td><td className="td">{pct(x.spent, x.target)}</td><td className="td whitespace-nowrap">{gap(x.spent, x.target)}</td><td className="td"><Missing days={x.missing} /></td></tr>)}</tbody></table></div>
  </>;
}

// One hue, light to dark, by share of the day's target reached.
const HEAT = [["#ffe9cc", "Under 50%"], ["#ffc981", "50 to 90%"], ["#ff9825", "90 to 110%"], ["#b85c00", "Over 110%"]] as const;
function Daylight(p: Hero) {
  const { title, spent, target } = p, diff = sum([spent, -target]);
  return <>
    <h1 className="hero-title max-w-3xl">{target <= 0 ? "No targets are due yet" : Math.abs(diff) < 0.05 ? "The team is exactly on target" : <>The team is <span className="text-brand">{h(Math.abs(diff))} {diff > 0 ? "ahead of" : "behind"}</span> target</>}</h1>
    <p className="mt-3 mb-8 text-base text-soft">{h(spent)} achieved of {h(target)}, {title}.</p>
    <div className="mb-10"><DayGrid {...p} /></div>
  </>;
}

/** Who worked how much on each day. */
function DayGrid(p: Props) {
  const { people, onOpen } = p, days = daily(p), wide = days.length > 14;
  const level = (s: number, t: number) => { const x = t > 0 ? s / t : 1; return x < 0.5 ? 0 : x < 0.9 ? 1 : x <= 1.1 ? 2 : 3; };
  return <>
    <div className="mb-3 flex flex-wrap items-end justify-between gap-4"><h2 className="font-semibold">Who worked when</h2>
      <ul className="flex gap-4 text-xs text-soft" aria-label="Share of the day's target">{HEAT.map(([c, n]) => <li key={c} className="flex items-center gap-1.5"><i className="size-3 rounded-sm" style={{ background: c }} />{n}</li>)}<li className="flex items-center gap-1.5"><i className="size-3 rounded-sm border-2 border-bad" />Missing</li></ul></div>
    <div className="overflow-x-auto"><table className="heat w-full table-fixed">
      <thead><tr><th className="w-24" />{days.map(({ d }) => <th key={d} className="pb-2 text-xs font-normal text-soft">{!wide && <span className="block">{dayLetter(d)}</span>}{single(d)}</th>)}<th className="w-28 pr-1 text-right text-xs font-normal text-soft">Achieved in period</th></tr></thead>
      <tbody>{people.map((x, i) => <tr key={x.e.id}><th className="text-left"><button className="cursor-pointer text-left text-sm leading-tight font-medium hover:underline" onClick={() => onOpen(x.e.id)}>{x.e.name}</button></th>
        {days.map(({ d, cells }) => { const c = cells[i], l = level(c.spent, c.target), text = `${x.e.name}, ${nice(d)}: ${c.spent ? `${h(c.spent)} of ${h(Math.round(c.target * 4) / 4)}` : c.note || "0h"}`;
          return <td key={d} className="p-0.5"><span title={text} className={`grid h-10 place-items-center rounded-md text-xs ${c.note === "Missing" ? "border-2 border-bad" : ""}`} style={{ background: c.spent ? HEAT[l][0] : c.note === "Missing" ? undefined : "var(--wash)", color: c.spent ? (l === 3 ? "#fff" : "#141414") : "var(--soft)" }}>
            {wide ? <span className="sr-only">{text}</span> : c.spent ? c.spent.toFixed(1).replace(".0", "") : <span className="sr-only">{c.note}</span>}</span></td>; })}
        <td className="pr-1 text-right text-sm"><strong>{pct(x.spent, x.target)}</strong><span className="block text-xs text-soft">{gap(x.spent, x.target)}</span></td></tr>)}</tbody></table></div>
  </>;
}
