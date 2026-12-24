import type { ReactNode } from "react";

// Значки нижнього меню. Кожен значок малюється двічі: як заливка (.ni-fill)
// і як контур (.ni-line). Який із шарів видно, залежить від обраного в налаштуваннях
// стилю значків (див. globals.css: плитки, дует, суцільні, контур).

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="ni-svg" aria-hidden="true">
      <g className="ni-fill">{children}</g>
      <g className="ni-line">{children}</g>
    </svg>
  );
}

export const HomeGlyph = () => (
  <Svg>
    <path d="M3.5 10.6 12 3.6l8.5 7v8.4a1.5 1.5 0 0 1-1.5 1.5h-4v-5.6h-6V20.5H5A1.5 1.5 0 0 1 3.5 19z" />
  </Svg>
);

// Групи: три людини
export const GroupsGlyph = () => (
  <Svg>
    <circle cx="12" cy="8" r="3.2" />
    <path d="M5.8 19.5c0-3.2 2.7-5.2 6.2-5.2s6.2 2 6.2 5.2z" />
    <circle cx="4.8" cy="10" r="2.1" />
    <circle cx="19.2" cy="10" r="2.1" />
  </Svg>
);

// Друзі й чати: хмаринка повідомлення
export const ChatGlyph = () => (
  <Svg>
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.6 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z" />
  </Svg>
);

export const BellGlyph = () => (
  <Svg>
    <path d="M18 9a6 6 0 1 0-12 0c0 6.3-2.6 8-2.6 8h17.2S18 15.3 18 9z" />
    <path d="M13.8 20.3a2 2 0 0 1-3.6 0" />
  </Svg>
);

// Шестерня: зубці рахуються формулою, тож вона симетрична й акуратна
function gearPath(teeth: number, outer: number, inner: number, hole: number): string {
  const cx = 12;
  const cy = 12;
  const step = (Math.PI * 2) / teeth;
  const pt = (r: number, a: number) =>
    `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  const parts: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const c = i * step - Math.PI / 2;
    parts.push(
      pt(inner, c - step * 0.34),
      pt(outer, c - step * 0.18),
      pt(outer, c + step * 0.18),
      pt(inner, c + step * 0.34)
    );
  }
  const ring = `M${parts.join("L")}Z`;
  // отвір посередині (малюється правилом evenodd)
  const holePath = `M${cx + hole} ${cy}a${hole} ${hole} 0 1 0 ${-2 * hole} 0a${hole} ${hole} 0 1 0 ${2 * hole} 0Z`;
  return ring + holePath;
}
const GEAR_D = gearPath(8, 9.4, 7.3, 3);

export const GearGlyph = () => (
  <Svg>
    <path d={GEAR_D} fillRule="evenodd" />
  </Svg>
);

export const PlusGlyph = () => (
  <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" aria-hidden="true">
    <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
  </svg>
);
