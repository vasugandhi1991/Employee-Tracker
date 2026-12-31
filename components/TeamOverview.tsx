import { useState } from "react";
import { addDays, deptName, h, key, nice, range, sum, targetOn, taskSummary, type State } from "@/lib/data";
import { Meter } from "./Director";
import Fold from "./Fold";
import { daysText, gap, pct, type PersonRow } from "./Performance";
import { RightNow } from "./Punch";
import SideArt from "./SideArt";
import { Banner, behind, Chip } from "./ui";

type Props = { state: State; people: PersonRow[]; title: string; onOpen: (id: string) => void; dates: string[]; today: string; project: string };

export default function TeamOverview(p: Props) {
  const { state, people, title, onOpen } = p;
  const spent = sum(people.map((x) => x.spent)), target = sum(people.map((x) => x.target)), late = people.filter((x) => behind(state, x.spent, x.target)), missing = sum(people.map((x) => x.missing.length)), days = { worked: sum(people.map((x) => x.days.worked)), due: sum(people.map((x) => x.days.due)) };
  const max = Math.max(1, ...people.flatMap((x) => [x.spent, x.target]));
  return <>
    <Banner title="Team overview" sub={title} stats={[["Hours achieved", h(spent), `of ${h(target)} target`], ["Of target", pct(spent, target), gap(spent, target)],
      ["Behind target", late.length, late.length === 1 ? late[0].e.name : late.length ? "people" : "No one"], p.project ? ["Days on this project", days.worked, "all people together"] : ["Days worked", days.worked, `of ${days.due} for everyone`],
      ["Days not submitted", missing, missing ? "marked on the cards" : "All in"]]} />
    <RightNow state={state} today={p.today} />
    <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{people.map((x, i) => <button key={x.e.id} onClick={() => onOpen(x.e.id)} className="card person-card grid cursor-pointer grid-cols-[3.75rem_1fr] overflow-hidden text-left">
      <span className="relative overflow-hidden"><SideArt dept={x.e.dept} letter={x.e.name[0]} flip={i % 2 === 1} /></span>
      <span className="block p-4"><span className="flex items-start justify-between gap-2"><span><strong className="block text-base leading-tight font-medium">{x.e.name}</strong><span className="text-[.8125rem] text-soft">{deptName(state, x.e.dept)}</span></span>
        <span className="flex items-center gap-2">{behind(state, x.spent, x.target) && <Chip kind="low">Behind</Chip>}<span className="num text-xl leading-tight font-medium">{pct(x.spent, x.target)}</span></span></span>
        <span className="mt-2 block"><Meter logged={x.spent} target={x.target} max={max} /></span>
        <span className="mt-2 block text-[.8125rem]"><span className="flex flex-wrap justify-between gap-x-3"><span>{gap(x.spent, x.target)}</span><span className="num text-soft">{x.days.due || x.days.worked ? `${daysText(x.days)} ${(x.days.due || x.days.worked) === 1 ? "day" : "days"}` : ""}</span></span>{x.missing.length > 0 && <><span className="mt-1 block font-medium text-bad">Missing: {x.missing.length > 2 ? `${x.missing.length} days` : x.missing.map(nice).join("; ")}</span></>}</span></span>
    </button>)}</div>
    <Fold id="who-worked-when" title="Who worked when" sub="Hours a day, coloured by share of that day's target"><DayGrid {...p} /></Fold>
  </>;
}

/** Hours for each person and day. Short periods show the last 14 days, so there is always a pattern to see. */
function daily({ state, people, dates, today, project }: Props) {
  const to = dates[dates.length - 1], span = dates.length < 10 ? range(addDays(to, -13), to) : dates;
  return span.map((d) => ({ d, cells: people.map(({ e }) => {
    const rows = taskSummary(state, e.id, [d], today).filter((r) => !project || r.task.project === project), day = state.days[key(e.id, d)];
    const spent = sum(rows.map((r) => r.spent)), target = rows.reduce((t, r) => t + r.target, 0);
    const note = day?.submitted ? (day.type !== "Leave" ? "" : day.type) : targetOn(state, e.id, d) === 0 ? "Off" : d === today ? "Due" : "Missed";
    return { e, spent, target, note };
  }) }));
}

// One hue, light to dark, by share of the day's target reached.
const HEAT = [["var(--heat-1)", "Under 50%"], ["var(--heat-2)", "50 to 90%"], ["var(--heat-3)", "90 to 110%"], ["var(--heat-4)", "Over 110%"]] as const;
const level = (s: number, t: number) => { const x = t > 0 ? s / t : 1; return x < 0.5 ? 0 : x < 0.9 ? 1 : x <= 1.1 ? 2 : 3; };
function DayGrid(p: Props) {
  const { people, onOpen } = p, days = daily(p), wide = days.length > 14;
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const point = (e: React.PointerEvent) => { const el = (e.target as Element).closest<HTMLElement>("[data-tip]"), r = el?.getBoundingClientRect(); setTip(el && r ? { text: el.dataset.tip!, x: Math.min(Math.max(r.x + r.width / 2, 110), innerWidth - 110), y: r.y } : null); };
  return <>
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[.8125rem] text-soft">{HEAT.map(([c, n]) => <li key={c} className="flex items-center gap-1.5"><i className="heat size-3 rounded-sm" style={{ background: c }} />{n}</li>)}<li className="flex items-center gap-1.5"><i className="size-3 rounded-sm border-2 border-bad" />Missed</li></ul>
    {tip && <p className="tip" style={{ left: tip.x, top: tip.y }} aria-hidden>{tip.text}</p>}
    <div className="overflow-x-auto" onPointerOver={point} onPointerLeave={() => setTip(null)} onScroll={() => setTip(null)}><table className="w-full min-w-[44rem] table-fixed">
      <thead><tr><th className="sticky left-0 w-24 bg-panel" />{days.map(({ d }) => <th key={d} className="pb-2 text-xs font-normal text-soft">{!wide && <span className="block">{nice(d).slice(0, 3)}</span>}{Number(d.slice(8))}</th>)}<th className="w-20 pb-2 text-right text-xs font-normal text-soft">Days</th><th className="w-24 pr-1 text-right text-xs font-normal text-soft">In period</th></tr></thead>
      <tbody>{people.map((x, i) => <tr key={x.e.id}><th className="sticky left-0 bg-panel text-left"><button className="cursor-pointer text-left text-sm leading-tight font-medium hover:underline" onClick={() => onOpen(x.e.id)}>{x.e.name}</button></th>
        {days.map(({ d, cells }) => { const c = cells[i], l = level(c.spent, c.target), text = `${x.e.name}, ${nice(d)}: ${c.spent ? `${h(c.spent)} of ${h(Math.round(c.target * 4) / 4)}` : c.note || "0h"}`;
          return <td key={d} className="p-0.5"><span data-tip={text} className={`grid h-9 place-items-center rounded-md text-xs ${c.spent ? (l < 2 ? "heat" : "") : c.note === "Missed" ? "border-2 border-bad font-medium" : ""}`} style={{ background: c.spent ? HEAT[l][0] : c.note === "Missed" ? undefined : "var(--wash)", color: c.spent ? `var(--on-heat-${l + 1})` : c.note === "Missed" ? "var(--bad)" : "var(--soft)" }}>
            {wide ? <span className="sr-only">{text}</span> : c.spent ? c.spent.toFixed(1).replace(".0", "") : c.note}</span></td>; })}
        <td className="num text-right text-sm">{daysText(x.days)}</td>
        <td className="pr-1 text-right text-sm"><strong>{pct(x.spent, x.target)}</strong><span className="block text-xs text-soft">{gap(x.spent, x.target)}</span></td></tr>)}</tbody></table></div>
  </>;
}
