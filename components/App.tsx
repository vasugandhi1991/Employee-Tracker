"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { save as send, signOut } from "@/app/actions";
import { setsGoals } from "@/lib/access";
import type { Change } from "@/lib/changes";
import { DEFAULTS, gone, seed, todayIn, type State } from "@/lib/data";
import type { Saved, Sheet } from "@/lib/source";
import Director from "./Director";
import EmployeeView from "./EmployeeView";
import ThemeToggle from "./ThemeToggle";
import EdgeGlow from "./motion/EdgeGlow";
import { Loading, NavSlot } from "./ui";

export default function App({ sheet }: { sheet: Sheet | null }) {
  const me = sheet?.viewer, leads = !me || me.access === "ADMIN" || me.team.length > 0, logs = !me || me.logs; // the sample has no sign-in and shows both sides
  const [state, setState] = useState<State | null>(null);
  const [admin, setAdmin] = useState(!me || !logs || me.access === "ADMIN");
  const [dept, setDept] = useState(""); // empty means all, admin only
  const [who, setWho] = useState("");
  const [today, setToday] = useState("");
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [opened, setOpened] = useState(""); // the day the forms were opened on
  const dirty = useRef(false), router = useRouter();

  useEffect(() => {
    const t = todayIn((sheet?.state.settings ?? DEFAULTS).timezone), s = sheet?.state ?? seed(t);
    if (!sheet && new URLSearchParams(location.search).get("view") === "employee") { setAdmin(false); setDept(s.depts[0]?.id ?? ""); }
    setToday(t); setOpened((was) => was || t); setState(s);
  }, [sheet]);
  // A page left open overnight moves to the new day, unless something typed would be lost. Coming back to the page fetches the latest.
  useEffect(() => {
    const check = () => { const t = todayIn((sheet?.state.settings ?? DEFAULTS).timezone); setToday(t); if (!dirty.current) setOpened(t); };
    const back = () => { if (document.visibilityState !== "visible") return; check(); if (sheet && !dirty.current) router.refresh(); };
    const timer = setInterval(check, 30_000);
    const team = leads ? setInterval(back, 60_000) : undefined; // so the team's punches show up without reloading
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(timer); clearInterval(team); document.removeEventListener("visibilitychange", back); };
  }, [sheet, router, leads]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);

  /** Sends one change to the server. On success every screen shows what the sheet now holds. */
  const save = async (c: Change): Promise<Saved> => {
    try { const r = await send(c); if (r.ok) setState(r.sheet.state); return r; }
    catch { return { ok: false, error: "Couldn't reach Worktrack. What you typed is still here. Check your connection, then try again." }; }
  };

  if (!state) return <Loading />;
  const leave = () => !dirty.current || confirm("Leave without saving your changes?");
  const switchTo = (f: () => void) => { if (leave()) { dirty.current = false; f(); } };
  const team = state.employees.filter((e) => e.dept === dept && !gone(e, today));
  const emp = me ? me.id : team.find((e) => e.id === who)?.id ?? team[0]?.id;
  const under = me && me.access !== "ADMIN" ? { ...state, employees: state.employees.filter((e) => e.id !== me.id) } : state; // a manager's own day is under My day
  const wide = admin ? "max-w-[88rem]" : "max-w-6xl"; // the team screens use the whole window
  const props = { state, save, today, dirty, leave };
  return (
    <NavSlot value={slot}>
      <EdgeGlow done />
      <header className="z-20 sm:sticky sm:top-0 border-b border-line bg-panel">
        <div className={`topbar mx-auto flex min-h-16 ${wide} flex-wrap items-center gap-x-6 px-4`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <p className="flex min-h-14 items-center gap-3"><img src="/logo.svg" alt="SparkupReach" width={105} height={48} /><span className="wordmark max-sm:sr-only">Worktrack</span></p>
          <div ref={setSlot} className="nav-slot" />
          <div className="topbar-end ml-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-soft">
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
            <ThemeToggle />
            {me && <form action={signOut} onSubmit={(e) => { if (!leave()) e.preventDefault(); }} className="flex items-center gap-3"><span className="font-medium text-ink max-sm:sr-only">{me.name}</span><button className="btn" title={`Signed in as ${me.name}`}><span className="max-sm:sr-only">Sign out</span><svg className="sm:hidden" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M10 4H5v16h5M9 12h11m-4.5-4.5L20 12l-4.5 4.5" /></svg></button></form>}
          </div>
        </div>
      </header>
        {(!sheet?.live || (!admin && sheet.problems.length > 0)) && <div className="border-b border-line bg-note">
          <div className={`mx-auto flex ${wide} flex-wrap items-center justify-between gap-x-4 px-4 py-1 text-xs`}>
            {!sheet ? <span>Sample: all hours and output are invented, and nothing can be saved.</span> : <div>
              {!sheet.live && <span>Test copy: entries are saved only on this computer, not in the Google Sheet.</span>}
              {!admin && sheet.problems.length > 0 && <details><summary className="cursor-pointer py-1 font-medium underline">{sheet.problems.length} {sheet.problems.length === 1 ? "thing" : "things"} to fix in the sheet</summary>
                <ul className="pb-2">{sheet.problems.map((x, i) => <li key={i}>{x.tab}{x.row ? `, row ${x.row}` : ""}: {x.text}</li>)}</ul></details>}
            </div>}
          </div>
        </div>}
      <main className={`mx-auto ${wide} px-4 py-5`}>
        {admin ? <Director key={opened} problems={sheet?.problems ?? []} canEdit={!me || me.corrects} whole={state} setsGoals={!me || setsGoals(me)} dept={dept} setDept={(d) => switchTo(() => setDept(d))} {...props} state={under} />
          : emp ? <EmployeeView key={`${emp} ${opened}`} emp={emp} {...props} /> : <p className="card p-4 text-sm text-soft">No one is in this department yet.</p>}
      </main>
    </NavSlot>
  );
}
export type ViewProps = {
  state: State; save: (c: Change) => Promise<Saved>; today: string;
  dirty: React.RefObject<boolean>; leave: () => boolean;
};
