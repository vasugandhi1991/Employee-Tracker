"use client";
import { useEffect, useState, type CSSProperties } from "react";

/** A number on rolling wheels, such as "7.5h", "3h 24m" or "10:42 am". It rolls up from zero, then from each value to the next. */
export default function Odometer({ children: text, className = "" }: { children: string; className?: string }) {
  const [up, setUp] = useState(false);
  useEffect(() => { const t = setTimeout(() => setUp(true), 40); return () => clearTimeout(t); }, []);
  let whole = 0, nth = 0;
  const parts = text.split(/(\d+)/).filter(Boolean).flatMap((part, p, all) => {
    if (!/^\d/.test(part)) return [<span key={`t${p}${part}`}>{part}</span>];
    const after = all[p - 1]?.endsWith("."), group = after ? `f${whole}` : `w${++whole}`; // decimals hang on the number before them
    return [...part].map((d, i) => <span key={`${group}.${after ? i : part.length - i}`} className="odo-d"><span className="odo-hold">0</span>
      <span className="odo-wheel" style={{ "--d": up ? Number(d) : 0, "--i": nth++ } as CSSProperties}>{Array.from({ length: 10 }, (_, n) => <span key={n}>{n}</span>)}</span></span>);
  });
  return <span className={`odo num ${className}`}><span className="sr-only">{text}</span><span aria-hidden>{parts}</span></span>;
}
