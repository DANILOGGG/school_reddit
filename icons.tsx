// Власний набір іконок сайту. Усі в одному стилі: однакова товщина лінії,
// закруглені кінці й «дуотон» (контур + м'яка заливка кольором іконки).
// Активна іконка заливається повністю.

type P = { className?: string; active?: boolean };

const svgProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};
const duo = (active?: boolean) => ({ fill: "currentColor", fillOpacity: active ? 1 : 0.16 });
const cut = { stroke: "rgb(var(--c-base))" }; // «вирізи» на суцільній іконці

export function HomeIcon({ className = "h-7 w-7", active }: P) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M4 10.6 12 4l8 6.6V19a1.5 1.5 0 0 1-1.5 1.5H15v-5H9v5H5.5A1.5 1.5 0 0 1 4 19z" {...duo(active)} />
      <path d="M9 20.5v-5h6v5" style={active ? cut : undefined} />
    </svg>
  );
}

export function FriendsIcon({ className = "h-7 w-7", active }: P) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="9" cy="8.2" r="3.4" {...duo(active)} />
      <path d="M2.8 19.8c0-3.3 2.7-5.5 6.2-5.5s6.2 2.2 6.2 5.5z" {...duo(active)} />
      <circle cx="17.2" cy="9" r="2.5" {...duo(active)} />
      <path d="M17.6 14.4c2.4.3 3.8 2.1 3.8 4.6" />
    </svg>
  );
}

export function BellIcon({ className = "h-7 w-7", active }: P) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M18 9a6 6 0 1 0-12 0c0 6.2-2.6 8-2.6 8h17.2S18 15.2 18 9z" {...duo(active)} />
      <path d="M13.8 20.4a2 2 0 0 1-3.6 0" />
    </svg>
  );
}

// Шестерня: зуби обчислюються, щоб форма завжди була рівною
function gearPath(): string {
  const teeth = 8;
  const pts: string[] = [];
  const pt = (r: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`;
  };
  for (let i = 0; i < teeth; i++) {
    const c = (360 / teeth) * i;
    pts.push(
      `${i === 0 ? "M" : "L"}${pt(7.3, c - 13)}`,
      `L${pt(9.7, c - 8)}`,
      `L${pt(9.7, c + 8)}`,
      `L${pt(7.3, c + 13)}`
    );
  }
  return pts.join(" ") + " Z";
}
const GEAR = gearPath();

export function SettingsIcon({ className = "h-7 w-7", active }: P) {
  return (
    <svg {...svgProps} className={className}>
      <path d={GEAR} {...duo(active)} />
      <circle cx="12" cy="12" r="2.9" style={active ? cut : undefined} />
    </svg>
  );
}

export function PlusIcon({ className = "h-7 w-7" }: P) {
  return (
    <svg {...svgProps} strokeWidth={2.8} className={className}>
      <path d="M12 5.5v13M5.5 12h13" />
    </svg>
  );
}

export function ChartIcon({ className = "h-6 w-6", active }: P) {
  return (
    <svg {...svgProps} className={className}>
      <rect x="4" y="12" width="4" height="8" rx="1.2" {...duo(active)} />
      <rect x="10" y="4" width="4" height="16" rx="1.2" {...duo(active)} />
      <rect x="16" y="9" width="4" height="11" rx="1.2" {...duo(active)} />
    </svg>
  );
}

export function InfoIcon({ className = "h-6 w-6", active }: P) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="12" cy="12" r="8.5" {...duo(active)} />
      <path d="M12 11v5M12 8h.01" />
    </svg>
  );
}

export function HeartIcon({ className = "h-6 w-6", active }: P) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M12 20s-7.5-4.6-7.5-10.3A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" {...duo(active)} />
    </svg>
  );
}

export function SendIcon({ className = "h-6 w-6", active }: P) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M20.5 4 3.5 10.8l6.3 2.4 2.4 6.3z" {...duo(active)} />
      <path d="m9.8 13.2 10.7-9.2" />
    </svg>
  );
}

export function ThemeIcon({ className = "h-6 w-6" }: P) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" fillOpacity={0.9} />
    </svg>
  );
}

export function SparkleIcon({ className = "h-6 w-6" }: P) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M11 3.5c.6 4.4 2.3 6.1 6.7 6.7-4.4.6-6.1 2.3-6.7 6.7-.6-4.4-2.3-6.1-6.7-6.7C8.7 9.6 10.4 7.9 11 3.5z" fill="currentColor" fillOpacity={0.16} />
      <path d="M18.5 15.5c.3 2 1 2.7 3 3-2 .3-2.7 1-3 3-.3-2-1-2.7-3-3 2-.3 2.7-1 3-3z" fill="currentColor" fillOpacity={0.5} />
    </svg>
  );
}

export function TypeIcon({ className = "h-6 w-6" }: P) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M5 7V5h14v2M12 5v14M9 19h6" />
    </svg>
  );
}

export function ZoomIcon({ className = "h-6 w-6" }: P) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M3.5 19 7.5 8l4 11M5 15h5" />
      <path d="m13.5 19 3.7-9.2 3.8 9.2M14.8 15.6h4.8" />
    </svg>
  );
}

// Плитка під іконку: однакова «підкладка» для всіх іконок у списках
export function IconTile({ children, tone = "soft" }: { children: React.ReactNode; tone?: "soft" | "solid" }) {
  return (
    <span
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1 ${
        tone === "solid"
          ? "bg-chalk text-base ring-white/10"
          : "bg-moss text-mint ring-chalk/20"
      }`}
    >
      {children}
    </span>
  );
}

// Логотип: міні-полотно 3×3 з «намальованих» пікселів
export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  const cells: [number, number, string][] = [
    [0, 0, "var(--c-mint)"],
    [2, 0, "var(--c-neon)"],
    [1, 1, "var(--c-paper)"],
    [0, 2, "var(--c-neon)"],
    [2, 2, "var(--c-mint)"],
  ];
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" shapeRendering="crispEdges">
      <rect width="24" height="24" rx="7" style={{ fill: "rgb(var(--c-chalk))" }} />
      {cells.map(([x, y, c]) => (
        <rect
          key={`${x}-${y}`}
          x={4 + x * 5.3}
          y={4 + y * 5.3}
          width="4.4"
          height="4.4"
          rx="1"
          style={{ fill: `rgb(${c})`, opacity: 0.95 }}
        />
      ))}
    </svg>
  );
}
