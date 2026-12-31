// One smooth gradient for each department, bottom to top, in the logo's colours.
const COLOURS: Record<string, [string, string]> = { pidilite: ["#ff8a14", "#ffb861"], design: ["#ffae0a", "#ffd84a"], tech: ["#fa6400", "#ff9340"] };

/** The coloured side of an employee card. Decorative: the name and department are written beside it. */
export default function SideArt({ dept, letter, flip }: { dept: string; letter: string; flip: boolean }) {
  const [from, to] = COLOURS[dept.toLowerCase()] ?? COLOURS.pidilite;
  return <svg viewBox="0 0 96 140" preserveAspectRatio="xMidYMid slice" className="side-art absolute inset-0 size-full" aria-hidden>
    <defs><linearGradient id={`flame-${dept}`} x1="0" y1="1" x2="0.3" y2="0"><stop offset="0" stopColor={from} /><stop offset="1" stopColor={to} /></linearGradient></defs>
    <rect x="-40" y="-40" width="176" height="220" fill={`url(#flame-${dept})`} />
    <g transform={flip ? "translate(96 0) scale(-1 1)" : undefined} fill="#fff">
      <path className="flame" fillOpacity=".16" d="M-6 190V74C14 78 24 60 20 34C44 48 50 70 52 84C64 70 66 48 82 28C80 58 98 66 104 84V190Z" />
      <path className="flame flame-2" fillOpacity=".18" d="M-6 190V112C10 114 20 104 20 86C38 96 44 110 46 120C58 112 62 98 74 86C74 106 92 110 104 122V190Z" />
    </g>
    <text x="48" y="85" textAnchor="middle" fontSize="38" fontWeight="600" fill="#141414">{letter}</text>
  </svg>;
}
