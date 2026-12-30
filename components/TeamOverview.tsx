import { addDays, h, key, nice, range, sum, targetOn, taskSummary, type State } from "@/lib/data";
import { Meter } from "./Director";
import { gap, pct, type PersonRow } from "./Performance";
import SideArt from "./SideArt";
import { Banner, behind, Chip } from "./ui";

type Props = { state: State; people: PersonRow[]; title: string; onOpen: (id: string) => void; dates: string[]; today: string; project: string };

export default function TeamOverview(p: Props) {
  const { state, people, title, onOpen } = p;
  const spent = sum(people.map((x) => x.spent)), target = sum(people.map((x) => x.target)), late = people.filter((x) => behind(x.spent, x.target)), missing = sum(people.map((x) => x.missing.length));
  const max = Math.max(1, ...people.flatMap((x) => [x.spent, x.target]));
  return <>
    <Banner title="Team overview" sub={title} stats={[["Hours achieved", h(spent), `of ${h(target)} target`], ["Of target", pct(spent, target), gap(spent, target)],
      ["Behind target", late.length, late.length === 1 ? late[0].e.name : late.length ? "people" : "No one"], ["Days not submitted", missing, missing ? "marked on the cards" : "All in"]]} />
    <div className="mb-8 grid grid-cols-3 gap-4">{people.map((x, i) => <button key={x.e.id} onClick={() => onOpen(x.e.id)} className="card person-card grid cursor-pointer grid-cols-[5rem_1fr] overflow-hidden text-left">
      <span className="relative overflow-hidden"><SideArt dept={x.e.dept} letter={x.e.name[0]} flip={i % 2 === 1} /></span>
      <span className="block p-3.5"><span className="flex items-start justify-between gap-2"><span><strong className="block text-base leading-tight font-medium">{x.e.name}</strong><span className="text-[.8125rem] text-soft">{state.depts.find((d) => d.id === x.e.dept)!.name}</span></span>
        <Chip kind={x.target <= 0 ? "none" : behind(x.spent, x.target) ? "low" : "good"}>{pct(x.spent, x.target)}</Chip></span>
        <span className="mt-2 block"><Meter logged={x.spent} target={x.target} max={max} /></span>
        <span className="mt-2 block text-[.8125rem]">{gap(x.spent, x.target)}{x.missing.length > 0 && <>. <span className="font-medium text-bad">Missing: {x.missing.length > 2 ? `${x.missing.length} days` : x.missing.map(nice).join("; ")}</span></>}</span></span>
    </button>)}</div>
    <section className="card mb-8 p-5"><DayGrid {...p} /></section>
  </>;
}

/** Hours for each person and day. Short periods show the last 14 days, so there is always a pattern to see. */
function daily({ state, people, dates, today, project }: Props) {
  const to = dates[dates.length - 1], span = dates.length < 10 ? range(addDays(to, -13), to) : dates;
  return span.map((d) => ({ d, cells: people.map(({ e }) => {
    const rows = taskSummary(state, e.id, [d], today).filter((r) => !project || r.task.project === project), day = state.days[key(e.id, d)];
    const spent = sum(rows.map((r) => r.spent)), target = rows.reduce((t, r) => t + r.target, 0);
    const note = day?.submitted ? (day.type === "Working" ? "" : day.type) : targetOn(state, e.id, d) === 0 ? "Off" : d === today ? "Due" : "Missed";
    return { e, spent, target, note };
  }) }));
}

// One hue, light to dark, by share of the day's target reached.
const HEAT = [["#ffe9cc", "Under 50%"], ["#ffc981", "50 to 90%"], ["#ff9825", "90 to 110%"], ["#b85c00", "Over 110%"]] as const;
const level = (s: number, t: number) => { const x = t > 0 ? s / t : 1; return x < 0.5 ? 0 : x < 0.9 ? 1 : x <= 1.1 ? 2 : 3; };
function DayGrid(p: Props) {
  const { people, onOpen } = p, days = daily(p), wide = days.length > 14;
  return <>
    <div className="mb-3 flex flex-wrap items-end justify-between gap-4"><div><h2>Who worked when</h2><p className="text-sm text-soft">Hours a day, coloured by share of that day&apos;s target</p></div>
      <ul className="flex gap-4 text-[.8125rem] text-soft">{HEAT.map(([c, n]) => <li key={c} className="flex items-center gap-1.5"><i className="size-3 rounded-sm" style={{ background: c }} />{n}</li>)}<li className="flex items-center gap-1.5"><i className="size-3 rounded-sm border-2 border-bad" />Missed</li></ul></div>
    <div className="overflow-x-auto"><table className="w-full table-fixed">
      <thead><tr><th className="w-24" />{days.map(({ d }) => <th key={d} className="pb-2 text-xs font-normal text-soft">{!wide && <span className="block">{nice(d).slice(0, 3)}</span>}{Number(d.slice(8))}</th>)}<th className="w-24 pr-1 text-right text-xs font-normal text-soft">In period</th></tr></thead>
      <tbody>{people.map((x, i) => <tr key={x.e.id}><th className="text-left"><button className="cursor-pointer text-left text-sm leading-tight font-medium hover:underline" onClick={() => onOpen(x.e.id)}>{x.e.name}</button></th>
        {days.map(({ d, cells }) => { const c = cells[i], l = level(c.spent, c.target), text = `${x.e.name}, ${nice(d)}: ${c.spent ? `${h(c.spent)} of ${h(Math.round(c.target * 4) / 4)}` : c.note || "0h"}`;
          return <td key={d} className="p-0.5"><span title={text} className={`grid h-10 place-items-center rounded-md text-xs ${c.note === "Missed" ? "border-2 border-bad font-medium" : ""}`} style={{ background: c.spent ? HEAT[l][0] : c.note === "Missed" ? undefined : "var(--wash)", color: c.spent ? (l === 3 ? "#fff" : "#141414") : c.note === "Missed" ? "var(--bad)" : "var(--soft)" }}>
            {wide ? <span className="sr-only">{text}</span> : c.spent ? c.spent.toFixed(1).replace(".0", "") : c.note}</span></td>; })}
        <td className="pr-1 text-right text-sm"><strong>{pct(x.spent, x.target)}</strong><span className="block text-xs text-soft">{gap(x.spent, x.target)}</span></td></tr>)}</tbody></table></div>
  </>;
}
