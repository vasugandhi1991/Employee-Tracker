"use client";
import { useEffect, useState } from "react";
/** Light running around the edge of the screen while the app loads. With done, it fades away. */
export default function EdgeGlow({ done }: { done?: boolean }) {
  const [gone, setGone] = useState(false);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setGone(true), 900); return () => clearTimeout(t); }, [done]);
  return gone ? null : <div className="edge-glow" data-done={done || undefined} aria-hidden><i /></div>;
}
