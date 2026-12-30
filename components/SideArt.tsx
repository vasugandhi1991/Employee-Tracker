import type { Design } from "./DesignHero";

// Everything here comes from the logo's flame. [panel, flame, highlight] for each department.
const COLOURS: Record<string, [string, string, string]> = {
  pidilite: ["#ffbf66", "#ff8a1f", "#ffe04d"], design: ["#ffdc3d", "#ff9f2e", "#fff3a8"], tech: ["#ff8126", "#ffcd38", "#ffb45c"],
};
// Flame Pro: one smooth gradient for each department, bottom to top.
const PRO: Record<string, [string, string]> = { pidilite: ["#ff8a14", "#ffb861"], design: ["#ffae0a", "#ffd84a"], tech: ["#fa6400", "#ff9340"] };
const INK = "#141414";
const spark = (x: number, y: number, r: number) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;
const point = (deg: number, r: number) => `${(48 + r * Math.cos((deg * Math.PI) / 180)).toFixed(1)},${(70 + r * Math.sin((deg * Math.PI) / 180)).toFixed(1)}`;
const BADGE = Array.from({ length: 28 }, (_, i) => point((i * 360) / 28, i % 2 ? 29 : 36)).join(" ");
const RAYS = Array.from({ length: 12 }, (_, i) => `48,70 ${point(i * 30, 130)} ${point(i * 30 + 15, 130)}`);
// Pen drawings, one set per card in turn.
const DOODLES = [
  "M17 9l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1ZM70 112c0-6 9-6 9 1s-15 9-16-2 19-17 24-3",
  "M12 34C22 14 40 14 46 28M46 28l-10-3M46 28l3-10M58 122l7-10 6 10 7-10 6 10 7-10",
  "M10 40l3-20 9 11 7-14 6 14 10-10 1 19ZM68 108h16M76 100v16M60 122h8M64 118v8",
  "M26 12 12 32h11l-6 17 18-23H23ZM66 118a8 8 0 1 0 16 0 8 8 0 1 0-16 0M84 104a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
];

/** The coloured side of an employee card. Decorative: the name and department are written beside it. */
export default function SideArt({ design, dept, letter, index }: { design: Design; dept: string; letter: string; index: number }) {
  const [base, mid, light] = COLOURS[dept] ?? COLOURS.pidilite, flip = index % 2 ? "translate(96 0) scale(-1 1)" : undefined;
  return <svg viewBox="0 0 96 140" preserveAspectRatio="xMidYMid slice" className="side-art absolute inset-0 size-full" aria-hidden>
    <rect x="-40" y="-40" width="176" height="220" fill={base} />
    {design === "g" && <>
      <defs><linearGradient id={`flame-${dept}`} x1="0" y1="1" x2="0.3" y2="0"><stop offset="0" stopColor={PRO[dept]?.[0] ?? PRO.pidilite[0]} /><stop offset="1" stopColor={PRO[dept]?.[1] ?? PRO.pidilite[1]} /></linearGradient></defs>
      <rect x="-40" y="-40" width="176" height="220" fill={`url(#flame-${dept})`} />
      <g transform={flip} fill="#fff">
        <path className="flame" fillOpacity=".16" d="M-6 190V74C14 78 24 60 20 34C44 48 50 70 52 84C64 70 66 48 82 28C80 58 98 66 104 84V190Z" />
        <path className="flame flame-2" fillOpacity=".18" d="M-6 190V112C10 114 20 104 20 86C38 96 44 110 46 120C58 112 62 98 74 86C74 106 92 110 104 122V190Z" />
      </g>
      <text x="48" y="85" textAnchor="middle" fontSize="42" fontWeight="600" fill={INK}>{letter}</text></>}
    {design === "f" && <>
      <g transform={flip} stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
        <path className="flame" fill={mid} d="M-6 190V60C8 70 14 60 11 42C26 52 30 68 34 76C42 60 38 34 58 12C56 38 79 48 76 74C84 68 86 56 86 46C99 64 104 90 102 190Z" />
        <path className="flame flame-2" fill={light} d="M4 190C-2 118 17 110 21 92C31 98 34 108 36 114C46 104 43 92 54 80C56 96 75 102 73 120C80 116 81 110 81 104C95 118 94 140 92 190Z" />
        <path fill="#fff" strokeWidth="2" d={spark(20, 24, 11) + spark(84, 26, 7)} />
      </g>
      <text x="48" y="94" textAnchor="middle" fontSize="64" fontWeight="700" fontStyle="italic" fill="#fff" stroke={INK} strokeWidth="7" strokeLinejoin="round" paintOrder="stroke">{letter}</text></>}
    {design === "d" && <>
      <path transform={flip} d="M-10 66C34 22 92 12 74-12M74-12C12 60 10 128 54 126S84 44 36 48-6 104-12 150" fill="none" stroke={mid} strokeWidth="17" strokeLinecap="round" />
      <path className="wiggle" d={DOODLES[index % 4]} fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <text x="48" y="97" textAnchor="middle" fontSize="84" fill={INK} stroke={INK} strokeWidth="2" style={{ fontFamily: "var(--font-pen)" }}>{letter}</text></>}
    {design === "e" && <>
      <g className="rays" fill={mid}>{RAYS.map((r) => <polygon key={r} points={r} />)}</g>
      <g fill={INK}>{Array.from({ length: 20 }, (_, i) => <circle key={i} cx={(i % 5) * 10 + (Math.floor(i / 5) % 2) * 5 + 2} cy={138 - Math.floor(i / 5) * 8} r={3 - Math.floor(i / 5) * 0.65} />)}</g>
      <g className="badge" transform={`rotate(${index % 2 ? 9 : -9} 48 70)`}><polygon points={BADGE} transform="translate(3 4)" fill={INK} /><polygon points={BADGE} fill="#fff" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
        <text x="48" y="85" textAnchor="middle" fontSize="42" fontWeight="700" fill={INK}>{letter}</text></g></>}
  </svg>;
}
