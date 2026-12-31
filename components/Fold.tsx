"use client";
import { useSyncExternalStore, type ReactNode } from "react";

// Which sections are folded away is remembered in this browser, so the page opens the way each person left it.
const watchers = new Set<() => void>(), name = (id: string) => `fold-${id}`;
const isOpen = (id: string) => { try { return localStorage.getItem(name(id)) !== "shut"; } catch { return true; } };
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
export function setFold(id: string, open: boolean) {
  try { if (open) localStorage.removeItem(name(id)); else localStorage.setItem(name(id), "shut"); } catch {}
  watchers.forEach((f) => f());
}

/** A card whose heading opens and closes it. */
export default function Fold({ id, title, sub, children }: { id: string; title: string; sub?: string; children: ReactNode }) {
  const open = useSyncExternalStore(watch, () => isOpen(id), () => true);
  return (
    <details id={id} className="card fold mb-5" open={open} onToggle={(e) => { if (e.currentTarget.open !== isOpen(id)) setFold(id, e.currentTarget.open); }}>
      <summary><span className="min-w-0"><h2>{title}</h2>{sub && <span className="block text-sm text-soft">{sub}</span>}</span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg></summary>
      <div>{children}</div>
    </details>
  );
}
