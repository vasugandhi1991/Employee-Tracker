import { useState } from "react";
import { addDays, h, nameKey, nice, sum, teamOutputs, type Project, type State } from "@/lib/data";
import { timeEach } from "@/lib/insight";
import Fold from "./Fold";
import Morph from "./motion/Morph";
import Odometer from "./motion/Odometer";
import { pct, type PersonRow } from "./Performance";

type Item = { p: Project; spent: number; target: number };

/** What each project produced. Pick a project to see its highlights. */
export default function ProjectOutputs({ state, dates, people, items, picked, onPick, onOpen }: { state: State; dates: string[]; people: PersonRow[]; items: Item[]; picked: string; onPick: (id: string) => void; onOpen: (id: string) => void }) {
  const all = items.map(({ p, spent, target }) => { const mine = people.map((x) => ({ e: x.e, rows: x.rows.filter((r) => r.task.project === p.id) })).filter((x) => x.rows.length);
    return { p, spent, target, mine, made: teamOutputs(mine.map((x) => ({ id: x.e.id, rows: x.rows })), state.outputTypes) }; });
  const now = all.find((x) => x.p.id === picked) ?? all.find((x) => x.made.length) ?? all[0];
  return (
    <Fold id="output" title="Output" sub="What each project produced">
      {!now ? <p className="text-sm text-soft">No projects have hours or targets in this period.</p> : <>
        <div className="strip stagger flex flex-wrap gap-2" role="group" aria-label="Project">{all.map((x) => <button key={x.p.id} type="button" className="pill" aria-pressed={x === now} onClick={() => onPick(x.p.id)}>{x.p.name}</button>)}</div>
        <Highlights key={now.p.id} {...now} state={state} dates={dates} onOpen={onOpen} />
      </>}
    </Fold>
  );
}

const spell = (min: number) => (min < 1 ? "under a minute" : min < 90 ? `${Math.round(min)} min` : h(Math.round((min / 60) * 4) / 4));

/** What was made, biggest first, with who made how many. */
export function OutputTiles({ people, state, dates, onOpen, wide = true }: { people: Pick<PersonRow, "e" | "rows">[]; state: State; dates: string[]; onOpen: (id: string) => void; wide?: boolean }) {
  const [every, setEvery] = useState(false), made = teamOutputs(people.map((x) => ({ id: x.e.id, rows: x.rows })), state.outputTypes), top = wide ? 8 : 6;
  const cost = timeEach(state, people, dates), old = timeEach(state, people, dates.map((d) => addDays(d, -dates.length)));
  const nameOf = (id: string) => people.find((x) => x.e.id === id)!.e.name;
  const shares = (by: Record<string, number>) => Object.entries(by).sort((a, b) => b[1] - a[1]);
  const count = (m: string) => sum(people.flatMap((x) => x.rows.map((r) => r.qty[m] ?? 0))), hunted = count("Creators hunted"), responded = count("Creators responded");
  if (!made.length) return <p className="mt-3 text-sm">No output quantities recorded in this period.</p>;
  return <>
    <ul className={`num cascade mt-3 grid gap-2 sm:grid-cols-2 ${wide ? "lg:grid-cols-4" : ""}`}>{(every ? made : made.slice(0, top)).map((o) => <li key={o.name} className="rounded-xl bg-wash p-4">
      <p className="flex items-baseline gap-2"><strong className="text-3xl leading-none font-medium tracking-tight"><Odometer>{String(o.total)}</Odometer></strong><span className="text-sm leading-snug">{o.name}</span></p>
      {(() => { const c = cost[nameKey(o.name)], was = old[nameKey(o.name)]; return c && <p className="mt-1.5 text-[.8125rem]">About {spell(c.each)} each{was && Math.abs(was.each - c.each) >= was.each * 0.1 && spell(was.each) !== spell(c.each) && <span className="text-soft">, {spell(was.each)} before</span>}</p>; })()}
      <span className="share" aria-hidden>{shares(o.by).map(([id, n]) => <i key={id} style={{ flexGrow: n }} />)}</span>
      <p className="text-[.8125rem] text-soft">{shares(o.by).map(([id, n], i) => <span key={id}>{i > 0 && ", "}<button type="button" className="cursor-pointer text-ink underline-offset-2 hover:underline" onClick={() => onOpen(id)}>{nameOf(id)}</button> {n}</span>)}</p>
      {o.parts.length > 1 && <p className="mt-1 text-[.8125rem] text-soft">{o.parts.map((b) => `${b.name} ${b.total}`).join(", ")}</p>}</li>)}</ul>
    {made.length > top && <button type="button" className="btn mt-3" aria-expanded={every} onClick={() => setEvery(!every)}><Morph>{every ? "Show fewer" : `Show all ${made.length}`}</Morph></button>}
    {made.some((o) => cost[nameKey(o.name)]) && <p className="mt-3 text-[.8125rem] text-soft">Time each counts the task&apos;s hours on the days that result was recorded.{made.some((o) => cost[nameKey(o.name)]?.shared) && " Results from the same task share those hours, so don't add them up."}</p>}
    {hunted > 0 && responded > 0 && <p className="num mt-4 text-sm"><strong className="font-medium">{pct(responded, hunted)}</strong> of the creators hunted responded, and <strong className="font-medium">{pct(count("Creators locked"), responded)}</strong> of those were locked.</p>}
  </>;
}

function Highlights({ spent, target, mine, state, dates, onOpen }: Item & { mine: Pick<PersonRow, "e" | "rows">[]; state: State; dates: string[]; onOpen: (id: string) => void }) {
  const notes = mine.flatMap((x) => x.rows.flatMap((r) => r.notes.map((n) => ({ ...n, who: x.e.name, task: r.task.name })))).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return (
    <div className="fade mt-4" aria-live="polite">
      <p className="num text-sm text-soft">{h(spent)}{target > 0 && ` of ${h(target)} target`}, by {mine.filter((x) => x.rows.some((r) => r.spent > 0)).map((x) => x.e.name).join(", ") || "no one yet"}</p>
      <OutputTiles people={mine} state={state} dates={dates} onOpen={onOpen} />
      {notes.length > 0 && <details className="mt-4 text-sm"><summary className="cursor-pointer py-1 font-medium text-brand">{notes.length} {notes.length === 1 ? "note" : "notes"} from the team</summary><ul className="mt-1">{notes.map((n, i) => <li key={i} className="py-1.5"><span className="text-soft">{nice(n.date)}, {n.who}, {n.task}:</span> {n.text}</li>)}</ul></details>}
    </div>
  );
}
