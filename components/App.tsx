"use client";
import { useEffect, useRef, useState } from "react";
import { iso, seed, type State } from "@/lib/data";
import Director from "./Director";
import EmployeeView from "./EmployeeView";
import { NavSlot } from "./ui";

const STORE = "worktrack-prototype-v8";
export default function App() {
  const [state, setState] = useState<State | null>(null);
  const [admin, setAdmin] = useState(true);
  const [dept, setDept] = useState(""); // empty means all, admin only
  const [who, setWho] = useState("");
  const [today, setToday] = useState("");
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const dirty = useRef(false);

  useEffect(() => {
    const t = iso(new Date());
    let s: State | null = null;
    try { s = JSON.parse(localStorage.getItem(STORE) ?? "null"); } catch { /* unreadable: start fresh */ }
    if (new URLSearchParams(location.search).get("view") === "employee") { setAdmin(false); setDept((s ?? seed(t)).depts[0].id); }
    setToday(t); setState(s ?? seed(t));
  }, []);
  useEffect(() => { if (state) try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* storage off */ } }, [state]);

  if (!state) return <p className="p-6 text-sm text-soft">Loading…</p>;
  const leave = () => !dirty.current || confirm("Leave without saving your changes?");
  const switchTo = (f: () => void) => { if (leave()) { dirty.current = false; f(); } };
  const team = state.employees.filter((e) => e.dept === dept);
  const emp = team.find((e) => e.id === who)?.id ?? team[0]?.id;
  const props = { state, setState: (f: (s: State) => State) => setState((s) => (s ? f(s) : s)), today, dirty, leave };
  return (
    <NavSlot value={slot}>
      <header className="sticky top-0 z-20 border-b border-line bg-panel">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center gap-6 px-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <p className="flex items-center gap-3"><img src="/logo.svg" alt="SparkupReach" width={105} height={48} /><span className="wordmark">Worktrack</span></p>
          <div ref={setSlot} className="self-stretch" />
          <div className="ml-auto flex items-center gap-4 text-sm text-soft">
            <label className="flex items-center gap-2">View
              <select className="field !w-auto text-ink" value={admin ? "admin" : "employee"} onChange={(e) => switchTo(() => { setAdmin(e.target.value === "admin"); if (!dept) setDept(state.depts[0].id); })}>
                <option value="admin">Admin</option><option value="employee">Employee</option>
              </select></label>
            {!admin && <label className="flex items-center gap-2">Department
              <select className="field !w-auto text-ink" value={dept} onChange={(e) => switchTo(() => setDept(e.target.value))}>
                {state.depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select></label>}
            {!admin && <label className="flex items-center gap-2">Name
              <select className="field !w-auto text-ink" value={emp} onChange={(e) => switchTo(() => setWho(e.target.value))}>
                {team.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select></label>}
          </div>
        </div>
      </header>
        <div className="border-b border-line bg-note">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 px-4 py-1 text-xs">
            <span>Prototype: all hours and output are invented.</span>
            <button className="cursor-pointer py-1 font-medium underline" onClick={() => { if (confirm("Reset all sample data? Your changes here will be lost.")) { dirty.current = false; setState(seed(today)); } }}>Reset sample data</button>
          </div>
        </div>
      <main className="mx-auto max-w-6xl px-4 py-6">
        {admin ? <Director dept={dept} setDept={(d) => switchTo(() => setDept(d))} {...props} /> : <EmployeeView key={emp} emp={emp} {...props} />}
      </main>
    </NavSlot>
  );
}
export type ViewProps = {
  state: State; setState: (f: (s: State) => State) => void; today: string;
  dirty: React.RefObject<boolean>; leave: () => boolean;
};
