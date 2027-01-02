import { useState, type CSSProperties } from "react";
import { addDays, h, key, loggedOn, monday, monthOf, nice, periodStats, range, sum, targetOn, taskSummary, type State } from "@/lib/data";
import { movers, outlook, weeksUpTo, type Move } from "@/lib/insight";
import Attention, { type Act } from "./Attention";
import Briefing from "./Briefing";
import Fold, { setFold } from "./Fold";
import Goals, { type GoalsFrom } from "./Goals";
import { add, daysText, pct, type PersonRow } from "./Performance";
import ProjectOutputs from "./ProjectOutputs";
import { RightNow } from "./Punch";
import Trend from "./Trend";
import { Avatar, behind, Fill, Ring } from "./ui";

type Props = { state: State; people: PersonRow[]; title: string; onOpen: (id: string) => void; act?: Act; goals: GoalsFrom; dates: string[]; today: string; project: string; /** The period before this one, to compare with. */ before?: { name: string; from: string; to: string }; /** The end of a period still under way. */ ahead?: { name: string; to: string } };

/** Hours for a quick look. The exact figure is one click away. */
export const about = (n: number) => h(n >= 10 ? Math.round(n) : Math.round(n * 2) / 2);
const names = (list: string[]) => new Intl.ListFormat("en-GB").format(list);

/** The whole team on one screen: how it is going, what needs someone, then who did what. */
export default function TeamOverview(p: Props) {
  const { state, people, onOpen, project } = p;
  const [picked, setPicked] = useState(""), [brief, setBrief] = useState(false);
  const projects = state.projects.map((x) => ({ p: x, ...add(people.flatMap((m) => m.rows.filter((r) => r.task.project === x.id))) })).filter((x) => x.spent > 0 || x.target > 0).sort((a, b) => b.spent - a.spent);
  const showOutput = (id: string) => { setPicked(id); const wait = document.querySelector<HTMLDetailsElement>("#output")?.open ? 0 : 400; setFold("output", true); // a closed section has to finish opening before there is room to scroll
    setTimeout(() => document.getElementById("output")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), wait); };
  const week = monday(p.dates[p.dates.length - 1]), now = { from: week, to: addDays(week, 6) }, { up, down } = movers(state, state.employees, { from: addDays(week, -7), to: addDays(week, -1) }, now, p.today);
  const moved = (m: Move, text: string) => <button type="button" className="who num" onClick={() => onOpen(m.e.id)}>{m.e.name}<b>{text}, {m.was}% to {m.is}%</b></button>;
  return <div className="bento">
    <Headline {...p} onBrief={() => setBrief(true)} />
    <RightNow state={state} today={p.today} />
    <div className="col at-main">
    <Fold id="team" title="Team" sub={`A full bar means the target was met${project ? " on this project" : ""}`}><Board {...p} /></Fold>
    {!project && <Trend id="trend" behind={state.settings.behind} weeks={weeksUpTo(state, state.employees.map((e) => e.id), p.dates[p.dates.length - 1], p.today)}>{(up || down) && <p className="mt-3 flex flex-wrap gap-1.5">{up && moved(up, "improved")}{down && moved(down, "slipped")}</p>}</Trend>}
    </div>
    <div className="col at-side">
    <Attention {...p} />
    <Goals {...p.goals} state={state} month={monthOf(p.dates[p.dates.length - 1])} today={p.today} project={project} />
    <Fold id="projects" title="Projects" sub="Choose one to see its output">
      {!projects.length ? <p className="text-sm text-soft">No project hours in this period.</p> : <ul className="-mx-2">{projects.map((x) => <li key={x.p.id}><button type="button" className="line" title={`${h(x.spent)} of ${h(x.target)} target`} onClick={() => showOutput(x.p.id)}>
        <span className="flex items-baseline justify-between gap-3"><span className="font-medium">{x.p.name}</span><span className="num text-sm"><strong className="font-medium">{about(x.spent)}</strong>{x.target > 0 && <span className="text-soft"> of {about(x.target)}</span>}</span></span>
        <span className="mt-2 block"><Fill value={x.spent} target={x.target} /></span></button></li>)}</ul>}
    </Fold>
    </div>
    <ProjectOutputs state={state} dates={p.dates} people={people} items={projects} picked={picked} onPick={setPicked} onOpen={onOpen} />
    {brief && <Briefing state={state} whole={p.goals.whole} today={p.today} setsHours={!!p.act} onClose={() => setBrief(false)} />}
  </div>;
}

/** One sentence that says how it is going, and the ring that shows it. */
function Headline({ state, people, title, before, ahead, dates, today, project, onBrief }: Props & { onBrief: () => void }) {
  const spent = sum(people.map((x) => x.spent)), target = sum(people.map((x) => x.target)), off = sum([target, -spent]);
  const worst = people.map((x) => ({ name: x.e.name, short: sum([x.target, -x.spent]), low: behind(state, x.spent, x.target) })).filter((x) => x.low).sort((a, b) => b.short - a.short);
  const last = before && !project ? people.map((x) => periodStats(state, x.e.id, before.from, before.to, before.to)) : [], lastTarget = sum(last.map((x) => x.target)), lastSpent = sum(last.map((x) => x.logged));
  const end = ahead && !project ? outlook(state, people.map((x) => x.e.id), dates[0], ahead.to, today) : null;
  const say = target <= 0 ? (spent > 0 ? `${about(spent)} logged, with no target` : "Nothing was due") : behind(state, spent, target) ? `The team is ${about(off)} short` : off < -0.5 ? `The team is ${about(-off)} ahead` : "The team is on target";
  return <section className="banner at-head" aria-label="How the team is doing">
    <Ring value={spent} target={target} />
    <div className="min-w-0 grow basis-72">
      <p className="text-sm">{title}</p><h1 className="mt-1">{say}</h1>
      <p className="num mt-2 max-w-prose text-[.9375rem]">{target > 0 && `${about(spent)} done of ${about(target)} due. `}{worst.length > 2 ? `${names(worst.slice(0, 2).map((x) => `${x.name} (${about(x.short)})`))} are furthest behind.` : worst.length ? `${names(worst.map((x) => `${x.name} (${about(x.short)})`))} ${worst.length > 1 ? "are" : "is"} behind.` : target > 0 ? "No one is behind." : ""}</p>
      {end && <p className="num mt-1 max-w-prose text-[.9375rem]">At the usual pace, {ahead!.name} ends at about <strong className="font-semibold">{end.likely}%</strong>.{end.best > end.likely && ` Full hours from here would make it ${end.best}%.`}</p>}
      {!end && lastTarget > 0 && target > 0 && <p className="num mt-1 text-sm">{before!.name} finished at {pct(lastSpent, lastTarget)}.</p>}
      <button type="button" className="btn mt-4" onClick={onBrief}>Morning summary</button>
    </div>
  </section>;
}

type Cell = { spent: number; target: number; is: "" | "missed" | "off" | "leave" | "due" | "ahead"; text: string };
/** The days of the period. A week always shows all seven, and anything over a month is shown week by week. */
function spans(dates: string[]) {
  const first = dates[0], last = dates[dates.length - 1];
  if (dates.length <= 7 && monday(first) === first) return range(first, addDays(first, 6)).map((d) => [d]);
  return dates.length <= 31 ? dates.map((d) => [d]) : [...Map.groupBy(dates, monday).values()].filter((x) => x[0] <= last);
}
function cellOf({ state, today, project }: Props, emp: string, days: string[]): Cell {
  const of = (d: string) => { const sent = !!state.days[key(emp, d)]?.submitted, due = d < today || sent;
    return { sent, target: !due ? 0 : project ? taskSummary(state, emp, [d], today).filter((r) => r.task.project === project).reduce((t, r) => t + r.target, 0) : targetOn(state, emp, d), missed: d < today && !sent && targetOn(state, emp, d) > 0 }; };
  const all = days.map(of), spent = sum(days.map((d) => loggedOn(state, emp, d, project))), target = sum(all.map((x) => x.target)), missed = all.filter((x) => x.missed).length, d = days[0];
  const when = days.length > 1 ? `${nice(d)} to ${nice(days[days.length - 1])}` : nice(d);
  const is = spent ? "" : d > today ? "ahead" : missed ? "missed" : days.length === 1 && state.days[key(emp, d)]?.submitted && state.days[key(emp, d)].type === "Leave" ? "leave" : d === today && targetOn(state, emp, d) > 0 && !all[0].sent ? "due" : target > 0 ? "" : "off";
  const words = { missed: days.length > 1 ? `${missed} days not submitted` : "not submitted", off: "nothing due", leave: "on leave", due: "not in yet", ahead: "still to come" };
  return { spent, target, is, text: `${when}: ${is ? words[is] : `${h(spent)}${target > 0 ? ` of ${h(Math.round(target * 4) / 4)}` : ""}${missed ? `, ${missed} not submitted` : ""}`}` };
}

/** One line for each person: their days, then how far they got. Those furthest behind come first. */
function Board(p: Props) {
  const { state, people, dates, onOpen } = p, cols = spans(dates), week = cols.length <= 7 && cols.every((c) => c.length === 1);
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const point = (e: React.PointerEvent) => { const el = (e.target as Element).closest<HTMLElement>("[data-tip]"), r = el?.getBoundingClientRect(); setTip(el && r ? { text: el.dataset.tip!, x: Math.min(Math.max(r.x + r.width / 2, 130), innerWidth - 130), y: r.y } : null); };
  const busy = people.filter((x) => x.spent > 0 || x.target > 0).sort((a, b) => (b.target - b.spent) - (a.target - a.spent)), idle = people.filter((x) => !busy.includes(x));
  return <>
    {tip && <p className="tip num" style={{ left: tip.x, top: tip.y }} aria-hidden>{tip.text}</p>}
    {busy.length > 0 && <div className="board" onPointerOver={point} onPointerLeave={() => setTip(null)}>
      <div className="board-row board-head" aria-hidden><span /><span className="cells">{cols.map((c, i) => <span key={c[0]}>{week ? <>{nice(c[0]).slice(0, 3)}</> : c.length > 1 ? (i % Math.ceil(cols.length / 6) === 0 ? nice(c[0]).slice(5) : "") : i % 5 === 0 ? Number(c[0].slice(8)) : ""}</span>)}</span><span /></div>
      <ul>{busy.map((x, r) => { const low = behind(state, x.spent, x.target); return <li key={x.e.id}><button type="button" className="board-row" onClick={() => onOpen(x.e.id)}>
        <span className="flex min-w-0 items-center gap-3"><Avatar name={x.e.name} dept={x.e.dept} /><span className="min-w-0"><span className="block truncate font-medium">{x.e.name}</span>
          <span className={`num block truncate text-[.8125rem] ${x.missing.length ? "font-medium text-bad" : "text-soft"}`}>{x.missing.length ? `${x.missing.length} ${x.missing.length === 1 ? "day" : "days"} not in` : x.days.due ? "All days in" : `${daysText(x.days)} ${x.days.worked === 1 ? "day" : "days"}`}</span></span></span>
        <span className="cells" aria-hidden>{cols.map((c, i) => { const v = cellOf(p, x.e.id, c), share = v.target > 0 ? Math.min(1, v.spent / v.target) : v.spent ? 1 : 0; return <span key={c[0]} className="cell" data-is={v.is || undefined} data-tip={v.text} style={{ "--i": Math.min(i + r, 24) } as CSSProperties}>{share > 0 && <i style={{ height: `${Math.max(8, share * 100)}%` }} />}</span>; })}</span>
        <span className="board-sum"><span className="flex items-baseline justify-between gap-3"><span className="num text-sm"><strong className="font-medium">{about(x.spent)}</strong>{x.target > 0 && <span className="text-soft"> of {about(x.target)}</span>}</span><strong className={`num text-lg leading-none font-medium ${low ? "text-low" : ""}`}>{pct(x.spent, x.target)}</strong></span>
          <span className="mt-2 block"><Fill value={x.spent} target={x.target} /></span></span>
      </button></li>; })}</ul>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[.8125rem] text-soft" aria-hidden><li className="flex items-center gap-2"><span className="cell key-cell"><i style={{ height: "55%" }} /></span>Filled to the share of the {cols[0].length > 1 ? "week" : "day"}&apos;s target</li><li className="flex items-center gap-2"><span className="cell key-cell" data-is="missed" />Not submitted</li><li className="flex items-center gap-2"><span className="cell key-cell" data-is="off" />Nothing due</li></ul>
    </div>}
    {idle.length > 0 && <div className={`flex flex-wrap items-center gap-1.5 text-sm ${busy.length ? "mt-4 border-t border-line pt-4" : ""}`}><span className="mr-1 text-soft">Nothing due so far:</span>{idle.map((x) => <button key={x.e.id} type="button" className="who" onClick={() => onOpen(x.e.id)}>{x.e.name}</button>)}</div>}
  </>;
}
