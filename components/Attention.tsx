"use client";
import { useState, type ReactNode } from "react";
import type { Change } from "@/lib/changes";
import { dayStamp } from "@/lib/changes";
import { h, key, loggedOn, nice, spreadWeek, sum, targetOn, type State } from "@/lib/data";
import { LONG, longDays, silentDays, silentTasks, withoutHours } from "@/lib/insight";
import type { Problem } from "@/lib/sheet";
import type { Saved } from "@/lib/source";
import type { PersonRow } from "./Performance";
import Metal from "./motion/Metal";
import Morph from "./motion/Morph";
import Odometer from "./motion/Odometer";
import { about } from "./TeamOverview";

/** What someone who may correct the team can do from here. Managers who can only look don't get one. */
export type Act = { save: (c: Change) => Promise<Saved>; onSaved: (m: string) => void; onEdit: (emp: string, date: string) => void; onHours: (emp: string) => void; problems: Problem[] };
type Props = { state: State; people: PersonRow[]; dates: string[]; today: string; project: string; onOpen: (id: string) => void; act?: Act };
const FEW = 4;

/** Only what someone has to act on. Choose a name to sort it out right here; it leaves the list once it is done. */
export default function Attention({ state, people, dates, today, project, onOpen, act }: Props) {
  const [open, setOpen] = useState(""), [wide, setWide] = useState<string[]>([]); // lists showing everyone
  const unsent = people.filter((x) => x.missing.length).sort((a, b) => b.missing.length - a.missing.length);
  const silent = people.map((x) => ({ ...x, hours: sum(silentTasks(x.rows).map((r) => r.spent)) })).filter((x) => x.hours > 0).sort((a, b) => b.hours - a.hours);
  const unset = project ? [] : people.filter((x) => withoutHours(state, x.e, today)), days = sum(unsent.map((x) => x.missing.length));
  const items: { id: string; big: string | number; text: string; who: { id: string; name: string; n?: string; fix: ReactNode }[] }[] = [
    { id: "days", big: days, text: days === 1 ? "day not submitted" : "days not submitted", who: unsent.map((x) => ({ id: x.e.id, name: x.e.name, n: String(x.missing.length), fix: act && <Missing state={state} emp={x.e.id} name={x.e.name} days={x.missing} act={act} /> })) },
    { id: "output", big: about(sum(silent.map((x) => x.hours))), text: "logged with no output", who: silent.map((x) => ({ id: x.e.id, name: x.e.name, n: about(x.hours), fix: act && <Silent emp={x.e.id} days={silentDays(state, x.e.id, x.rows, dates)} tasks={silentTasks(x.rows).map((r) => r.task.name)} act={act} /> })) },
    { id: "hours", big: unset.length, text: unset.length === 1 ? "person has no working hours set" : "people have no working hours set", who: unset.map((x) => ({ id: x.e.id, name: x.e.name, fix: act && <SetHours emp={x.e.id} name={x.e.name} today={today} act={act} /> })) },
  ].filter((x) => x.who.length);
  const long = project ? [] : people.map((x) => ({ ...x, on: longDays(state, x.e.id, dates) })).filter((x) => x.on.length).sort((a, b) => b.on.length - a.on.length);
  if (long.length) items.push({ id: "long", big: sum(long.map((x) => x.on.length)), text: `long days, ${LONG} hours or more`, who: long.map((x) => ({ id: x.e.id, name: x.e.name, n: String(x.on.length), fix: act && <Long state={state} emp={x.e.id} days={x.on} act={act} /> })) });
  const problems = act?.problems ?? [];
  return <section className="card at-act p-5" aria-labelledby="attention">
    <h2 id="attention">Needs attention</h2>
    {!items.length && !problems.length ? <p className="mt-2 text-sm text-soft">Nothing right now. Every day is in and every task has output.</p> :
      <ul className="cascade mt-3 grid gap-4">{items.map((x) => { const on = act && x.who.find((w) => open === `${x.id} ${w.id}`), few = wide.includes(x.id) ? x.who : x.who.slice(0, 6); return <li key={x.id}>
        <p className="flex items-baseline gap-2"><strong className="num text-2xl leading-none font-medium tracking-tight"><Odometer>{String(x.big)}</Odometer></strong><span className="text-sm">{x.text}</span></p>
        <p className="stagger mt-2 flex flex-wrap gap-1.5">{few.map((w) => <button key={w.id} type="button" className="who num" aria-expanded={act ? w === on : undefined} onClick={() => (act ? setOpen(w === on ? "" : `${x.id} ${w.id}`) : onOpen(w.id))}>{w.name}{w.n && <b>{w.n}</b>}</button>)}{few.length < x.who.length && <button type="button" className="btn btn-quiet !min-h-[1.9rem] !px-2" onClick={() => setWide([...wide, x.id])}>{x.who.length - few.length} more</button>}</p>
        {on && <div key={on.id} className="fix fade">{on.fix}{x.id !== "hours" && <button type="button" className="btn btn-quiet mt-1 !min-h-8 !px-2" onClick={() => onOpen(on.id)}>Open {on.name}&apos;s page</button>}</div>}
      </li>; })}
      {problems.length > 0 && <li><details><summary className="cursor-pointer"><strong className="num mr-2 text-2xl leading-none font-medium tracking-tight">{problems.length}</strong><span className="text-sm">{problems.length === 1 ? "thing" : "things"} to fix in the Google Sheet</span></summary>
        <ul className="fix grid gap-1.5">{problems.map((p, i) => <li key={i}><span className="text-soft">{p.tab}{p.row ? `, row ${p.row}` : ""}:</span> {p.text}</li>)}</ul></details></li>}
      </ul>}
  </section>;
}

/** Days someone hasn't sent in. Leave is only offered where no hours are logged, because it would clear them. */
function Missing({ state, emp, name, days, act }: { state: State; emp: string; name: string; days: string[]; act: Act }) {
  const [all, setAll] = useState(false), [ask, setAsk] = useState<string[]>([]), [busy, setBusy] = useState(""), [error, setError] = useState("");
  const list = [...days].reverse(), empty = list.filter((d) => !loggedOn(state, emp, d));
  const leave = async () => {
    let s = state, n = 0; setError("");
    for (const date of ask) {
      setBusy(ask.length > 1 ? `Saving ${n + 1} of ${ask.length}…` : "Saving…");
      const day = s.days[key(emp, date)], r = await act.save({ kind: "day", emp, date, base: dayStamp(s, emp, date), type: "Leave", lunch: 0, remarks: day?.remarks ?? "", improve: day?.improve ?? "", work: [], lists: {} });
      if (!r.ok) { setError(r.error); break; }
      s = r.sheet.state; n++;
    }
    setBusy(""); setAsk([]);
    if (n) act.onSaved(`Marked ${n === 1 ? nice(ask[0]) : `${n} days`} as leave for ${name}.`);
  };
  return <>
    {ask.length > 0 ? <div><p>Mark {ask.length === 1 ? nice(ask[0]) : `all ${ask.length} empty days, ${nice(ask[ask.length - 1])} to ${nice(ask[0])},`} as leave for {name}? {name} will see this.</p>
      <p className="stagger mt-2 flex gap-2"><Metal type="button" className="!min-h-9" disabled={!!busy} onClick={leave}><Morph>{busy || "Mark as leave"}</Morph></Metal><button type="button" className="btn !min-h-9" disabled={!!busy} onClick={() => setAsk([])}>Cancel</button></p></div>
    : <><ul>{(all ? list : list.slice(0, FEW)).map((d) => { const spent = loggedOn(state, emp, d); return <li key={d} className="fix-row"><span className="num grow">{nice(d)}{spent > 0 && <span className="text-soft">, {h(spent)} not sent</span>}</span>
        <button type="button" className="fix-do" aria-label={`Fill in ${nice(d)}`} onClick={() => act.onEdit(emp, d)}>Fill in</button>{!spent && <button type="button" className="fix-do" aria-label={`Mark ${nice(d)} as leave`} onClick={() => { setError(""); setAsk([d]); }}>Leave</button>}</li>; })}</ul>
      <p className="flex flex-wrap gap-x-1">{list.length > FEW && <button type="button" className="btn btn-quiet !min-h-8 !px-2" onClick={() => setAll(!all)}><Morph>{all ? "Show fewer" : `Show all ${list.length}`}</Morph></button>}
        {empty.length > 1 && <button type="button" className="btn btn-quiet !min-h-8 !px-2" onClick={() => { setError(""); setAsk(empty); }}>Mark all as leave</button>}</p></>}
    {error && <p role="alert" className="mt-2 font-medium text-bad">{error}</p>}
  </>;
}

/** Days with hours and nothing said about the result. */
function Silent({ emp, days, tasks, act }: { emp: string; days: string[]; tasks: string[]; act: Act }) {
  const [all, setAll] = useState(false), list = [...days].reverse();
  return <><p className="text-soft">{tasks.join(", ")}. Choose a day to add the output.</p>
    <p className="mt-2 flex flex-wrap gap-1.5">{(all ? list : list.slice(0, 6)).map((d) => <button key={d} type="button" className="fix-do num" onClick={() => act.onEdit(emp, d)}>{nice(d)}</button>)}{list.length > 6 && <button type="button" className="btn btn-quiet !min-h-8 !px-2" onClick={() => setAll(!all)}><Morph>{all ? "Show fewer" : `Show all ${list.length}`}</Morph></button>}</p></>;
}

/** Long days, longest first. Either the plan is too big or the work needs sharing, so both are in reach. */
function Long({ state, emp, days, act }: { state: State; emp: string; days: string[]; act: Act }) {
  const list = days.map((d) => ({ d, n: loggedOn(state, emp, d) })).sort((a, b) => b.n - a.n).slice(0, 5);
  return <><ul>{list.map(({ d, n }) => <li key={d} className="fix-row num"><span className="grow">{nice(d)}</span><span><strong className="font-medium">{h(n)}</strong><span className="text-soft"> of {h(targetOn(state, emp, d))} planned</span></span></li>)}</ul>
    {days.length > list.length && <p className="text-soft">The longest {list.length} of {days.length}.</p>}
    <button type="button" className="btn btn-quiet mt-1 !min-h-8 !px-2" onClick={() => act.onHours(emp)}>Change working hours</button></>;
}

/** A weekly total is enough to start with; each day can be set on the Working hours tab. */
function SetHours({ emp, name, today, act }: { emp: string; name: string; today: string; act: Act }) {
  const [week, setWeek] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), n = Number(week);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(n > 0 && n <= 144 && Number.isInteger(n * 4))) return setError("Enter a weekly total up to 144 hours, in steps of 0.25.");
    setBusy(true); setError("");
    const r = await act.save({ kind: "hours", emp, from: today, week: spreadWeek([0, 0, 0, 0, 0, 0, 0], n), targets: {} });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    act.onSaved(`Saved ${name}'s working hours: ${h(n)} a week.`);
  };
  return <form onSubmit={save} noValidate><label className="flex flex-wrap items-center gap-2">Hours a week for {name}<input className="field num !w-20" inputMode="decimal" value={week} onChange={(e) => { setWeek(e.target.value); setError(""); }} /><button className="btn !min-h-10" disabled={busy}>{busy ? "Saving…" : "Save"}</button></label>
    <p className="mt-2 text-soft">Spread over Monday to Saturday, from today.</p>{error && <p role="alert" className="mt-1 font-medium text-bad">{error}</p>}
    <button type="button" className="btn btn-quiet mt-1 !min-h-8 !px-2" onClick={() => act.onHours(emp)}>Set each day instead</button></form>;
}
