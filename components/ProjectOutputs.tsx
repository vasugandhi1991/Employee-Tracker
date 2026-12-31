import { useState } from "react";
import { h, nice, sum, teamOutputs, type Project, type State } from "@/lib/data";
import Fold from "./Fold";
import { pct, type PersonRow } from "./Performance";
import { toneOf } from "./ui";

type Item = { p: Project; spent: number };

/** What each project produced. Pick a project to see its highlights. */
export default function ProjectOutputs({ state, people, items, picked, onPick, onOpen }: { state: State; people: PersonRow[]; items: Item[]; picked: string; onPick: (id: string) => void; onOpen: (id: string) => void }) {
  const all = items.map(({ p, spent }) => { const mine = people.map((x) => ({ e: x.e, rows: x.rows.filter((r) => r.task.project === p.id) })).filter((x) => x.rows.length);
    return { p, spent, mine, made: teamOutputs(mine.map((x) => ({ id: x.e.id, rows: x.rows })), state.outputTypes) }; });
  const now = all.find((x) => x.p.id === picked) ?? all.find((x) => x.made.length) ?? all[0];
  return (
    <Fold id="project-outputs" title="Output by project" sub="Choose a project to see what it produced">
      {!now ? <p className="text-sm text-soft">No projects have hours or targets in this period.</p> : <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" role="group" aria-label="Project">{all.map((x) =>
          <button key={x.p.id} type="button" className="pick project-pick" data-tone={toneOf(state, x.p.id)} aria-pressed={x === now} onClick={() => onPick(x.p.id)}>
            <i /><span className="min-w-0"><span className="block truncate font-medium">{x.p.name}</span><span className="num block text-[.8125rem] text-soft">{x.made.length ? `${x.made.length} ${x.made.length === 1 ? "output" : "kinds of output"}` : "No output yet"}</span></span></button>)}</div>
        <Highlights key={now.p.id} {...now} onOpen={onOpen} />
      </>}
    </Fold>
  );
}

const TOP = 4, ROWS = 8;
function Highlights({ p, spent, mine, made, onOpen }: Item & { mine: Pick<PersonRow, "e" | "rows">[]; made: ReturnType<typeof teamOutputs>; onOpen: (id: string) => void }) {
  const [every, setEvery] = useState(false);
  const nameOf = (id: string) => mine.find((x) => x.e.id === id)!.e.name;
  const shares = (by: Record<string, number>) => Object.entries(by).sort((a, b) => b[1] - a[1]);
  const lead = (o: (typeof made)[number]) => { const [first, ...rest] = shares(o.by); return rest.length ? (rest[0][1] === first[1] ? shares(o.by).map(([id, n]) => `${nameOf(id)} ${n}`).join(", ") : `Most by ${nameOf(first[0])}, ${first[1]}`) : `All by ${nameOf(first[0])}`; };
  const count = (m: string) => sum(mine.flatMap((x) => x.rows.map((r) => r.qty[m] ?? 0))), hunted = count("Creators hunted"), responded = count("Creators responded");
  const empty = mine.flatMap((x) => x.rows.filter((r) => r.spent > 0 && !Object.keys(r.qty).length && !r.notes.length).map((r) => ({ e: x.e, r })));
  const notes = mine.flatMap((x) => x.rows.flatMap((r) => r.notes.map((n) => ({ ...n, who: x.e.name, task: r.task.name })))).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const Note = ({ n }: { n: (typeof notes)[number] }) => <li className="py-1.5"><span className="text-soft">{nice(n.date)}, {n.who}, {n.task}:</span> {n.text}</li>;
  return (
    <div className="fade mt-6" aria-live="polite">
      <h3 className="text-xl leading-tight font-medium tracking-tight">{p.name} highlights</h3>
      <p className="num mt-0.5 text-sm text-soft">{h(spent)} spent by {mine.filter((x) => x.rows.some((r) => r.spent > 0)).map((x) => x.e.name).join(", ") || "no one yet"}</p>
      {!made.length ? <p className="mt-4 text-sm">No output quantities were recorded for {p.name} in this period.</p> : <>
        <dl className="num mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">{made.slice(0, TOP).map((o) => <div key={o.name} className="rounded-xl bg-wash p-4">
          <dt className="text-sm leading-snug">{o.name}</dt><dd className="mt-1 text-3xl leading-tight font-medium tracking-tight">{o.total}</dd><dd className="mt-1 text-[.8125rem] text-soft">{lead(o)}</dd></div>)}</dl>
        {hunted > 0 && <p className="num mt-4 text-sm"><strong className="font-medium">{pct(responded, hunted)}</strong> of the creators hunted responded{responded > 0 && <>, and <strong className="font-medium">{pct(count("Creators locked"), responded)}</strong> of those were locked</>}.</p>}
        <table className="stack num mt-5 w-full"><thead><tr><th className="th !pl-0">Output</th><th className="th !text-right">Total</th><th className="th w-3/5 sm:!pl-8">Who made it</th></tr></thead>
          <tbody>{(every ? made : made.slice(0, ROWS)).map((o) => <tr key={o.name}><td className="td sm:!pl-0"><span className="font-medium">{o.name}</span>{o.parts.length > 1 && <span className="block text-[.8125rem] text-soft">{o.parts.map((b) => `${b.name} ${b.total}`).join(", ")}</span>}</td>
            <td className="td text-right font-medium" data-label="Total">{o.total}</td><td className="td text-soft sm:!pl-8">{shares(o.by).map(([id, n], i) => <span key={id}>{i > 0 && ", "}<button type="button" className="cursor-pointer text-ink underline-offset-2 hover:underline" onClick={() => onOpen(id)}>{nameOf(id)}</button> {n}</span>)}</td></tr>)}</tbody></table>
        {made.length > ROWS && <button type="button" className="btn mt-3" aria-expanded={every} onClick={() => setEvery(!every)}>{every ? "Show fewer" : `Show all ${made.length} outputs`}</button>}
      </>}
      {empty.length > 0 && <p className="mt-4 text-sm"><span className="font-medium text-bad">Hours but no output recorded:</span> {empty.map(({ e, r }) => `${r.task.name} (${e.name}, ${h(r.spent)})`).join("; ")}</p>}
      {notes.length > 0 && <div className="mt-5 text-sm"><h4 className="font-medium">Latest notes</h4><ul className="mt-1">{notes.slice(0, 3).map((n, i) => <Note key={i} n={n} />)}</ul>
        {notes.length > 3 && <details><summary className="cursor-pointer py-1 text-brand">{notes.length - 3} more</summary><ul>{notes.slice(3).map((n, i) => <Note key={i} n={n} />)}</ul></details>}</div>}
    </div>
  );
}
