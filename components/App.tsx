"use client";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/actions";
import { DEFAULTS, gone, seed, todayIn, type State } from "@/lib/data";
import type { Sheet } from "@/lib/source";
import Director from "./Director";
import EmployeeView from "./EmployeeView";
import { Loading, NavSlot } from "./ui";

const SAMPLE = "sample", store = (sheet: Sheet | null) => `worktrack-local-v10|${sheet?.viewer.id ?? SAMPLE}`; // each person's test entries are kept apart
type Saved = { stamp: string; state: State };
/** What this browser saved. When the sheet has changed since, its people, tasks and targets win and only the entries are kept. */
function restore(sheet: Sheet | null, fresh: State): State {
  let saved: Saved | null = null;
  try { saved = JSON.parse(localStorage.getItem(store(sheet)) ?? "null"); } catch { /* unreadable: start fresh */ }
  if (saved?.stamp === (sheet?.stamp ?? SAMPLE)) return saved.state;
  if (!saved || !sheet) return fresh;
  // Access may have changed too, so only entries of people this person can still see come back.
  const keep = <T,>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).filter(([k]) => fresh.employees.some((e) => e.id === k.split("|")[0])));
  const { time, out, days } = saved.state;
  return { ...fresh, time: { ...fresh.time, ...keep(time) }, out: { ...fresh.out, ...keep(out) }, days: { ...fresh.days, ...keep(days) } };
}

export default function App({ sheet }: { sheet: Sheet | null }) {
  const me = sheet?.viewer, leads = !me || me.access === "ADMIN" || me.team.length > 0, logs = !me || me.logs; // the sample has no sign-in and shows both sides
  const [state, setState] = useState<State | null>(null);
  const [admin, setAdmin] = useState(!me || !logs || me.access === "ADMIN");
  const [dept, setDept] = useState(""); // empty means all, admin only
  const [who, setWho] = useState("");
  const [today, setToday] = useState("");
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const dirty = useRef(false);

  useEffect(() => {
    const t = todayIn((sheet?.state.settings ?? DEFAULTS).timezone), s = restore(sheet, sheet?.state ?? seed(t));
    if (!sheet && new URLSearchParams(location.search).get("view") === "employee") { setAdmin(false); setDept(s.depts[0]?.id ?? ""); }
    setToday(t); setState(s);
  }, [sheet]);
  useEffect(() => { if (state) try { localStorage.setItem(store(sheet), JSON.stringify({ stamp: sheet?.stamp ?? SAMPLE, state } satisfies Saved)); } catch { /* storage off */ } }, [state, sheet]);

  if (!state) return <Loading />;
  const leave = () => !dirty.current || confirm("Leave without saving your changes?");
  const switchTo = (f: () => void) => { if (leave()) { dirty.current = false; f(); } };
  const team = state.employees.filter((e) => e.dept === dept && !gone(e, today));
  const emp = me ? me.id : team.find((e) => e.id === who)?.id ?? team[0]?.id;
  const under = me && me.access !== "ADMIN" ? { ...state, employees: state.employees.filter((e) => e.id !== me.id) } : state; // a manager's own day is under My day
  const props = { state, setState: (f: (s: State) => State) => setState((s) => (s ? f(s) : s)), today, dirty, leave };
  return (
    <NavSlot value={slot}>
      <header className="z-20 sm:sticky sm:top-0 border-b border-line bg-panel">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center gap-x-6 px-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <p className="flex min-h-14 items-center gap-3"><img src="/logo.svg" alt="SparkupReach" width={105} height={48} /><span className="wordmark max-sm:sr-only">Worktrack</span></p>
          <div ref={setSlot} className="nav-slot" />
          <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-soft">
            {leads && logs && <div role="group" aria-label="View" className="switch">{[true, false].map((x) =>
              <button key={String(x)} aria-pressed={admin === x} onClick={() => { if (admin !== x) switchTo(() => { setAdmin(x); if (!dept) setDept(state.depts[0]?.id ?? ""); }); }}>{x ? (me ? "Team" : "Admin") : me ? "My day" : "Employee"}</button>)}</div>}
            {!me && !admin && <label className="flex items-center gap-2">Department
              <select className="field !w-auto text-ink" value={dept} onChange={(e) => switchTo(() => setDept(e.target.value))}>
                {state.depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select></label>}
            {!me && !admin && emp && <label className="flex items-center gap-2">Name
              <select className="field !w-auto text-ink" value={emp} onChange={(e) => switchTo(() => setWho(e.target.value))}>
                {team.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select></label>}
            {me && <form action={signOut} onSubmit={(e) => { if (!leave()) e.preventDefault(); }} className="flex items-center gap-3"><span className="font-medium text-ink">{me.name}</span><button className="btn">Sign out</button></form>}
          </div>
        </div>
      </header>
        <div className="border-b border-line bg-note">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 px-4 py-1 text-xs">
            {!sheet ? <span>Prototype: all hours and output are invented.</span> : <div>
              <span>Local test: real team, tasks and targets from the sheet. Entries are saved only in this browser.</span>
              {sheet.problems.length > 0 && <details><summary className="cursor-pointer py-1 font-medium underline">{sheet.problems.length} {sheet.problems.length === 1 ? "thing" : "things"} to fix in the sheet</summary>
                <ul className="pb-2">{sheet.problems.map((x, i) => <li key={i}>{x.tab}{x.row ? `, row ${x.row}` : ""}: {x.text}</li>)}</ul></details>}
            </div>}
            <button className="cursor-pointer py-1 font-medium underline" onClick={() => { if (confirm(sheet ? "Clear everything entered in this browser? The sheet is not affected." : "Reset all sample data? Your changes here will be lost.")) { dirty.current = false; setState(sheet?.state ?? seed(today)); } }}>{sheet ? "Clear test entries" : "Reset sample data"}</button>
          </div>
        </div>
      <main className="mx-auto max-w-6xl px-4 py-6">
        {admin ? <Director canEdit={!me || me.corrects} dept={dept} setDept={(d) => switchTo(() => setDept(d))} {...props} state={under} />
          : emp ? <EmployeeView key={emp} emp={emp} {...props} /> : <p className="card p-4 text-sm text-soft">No one is in this department yet.</p>}
      </main>
    </NavSlot>
  );
}
export type ViewProps = {
  state: State; setState: (f: (s: State) => State) => void; today: string;
  dirty: React.RefObject<boolean>; leave: () => boolean;
};
