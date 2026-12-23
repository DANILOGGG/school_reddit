"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient, getClientUserId } from "@/lib/supabase/client";

// Івент «Піксель-арт»: спільне поле 500×500, яке малюють усі разом.
//
// - Панель при заході на сайт згорнута й показує банер; клік по ньому розгортає її.
// - Клік/дотик ставить піксель обраним кольором; можна замальовувати чужі.
// - Пікселі в тебе з'являються одразу, а на сервер йдуть пачками (раз на ~0.7 с).
//   Усе зберігається в базі: після виходу з сайту поле лишається таким самим.
// - Коли хтось малює, інші бачать його піксель і маленький нік над ним ~10 секунд
//   (Supabase Realtime Broadcast). Це лише показ «наживо»: правда — у базі.
// - Раз на 30 секунд підтягуються всі зміни з бази.
// - Колір: базові кольори + колірне колесо (будь-який відтінок) + яскравість + hex.
// - Масштаб: колесо миші, кнопки + / −, щипок двома пальцями.

const SIZE = 500;
const EMPTY = 0xffffffff; // «порожня клітинка»; справжні кольори ≤ 0xFFFFFF
const POLL_MS = 30_000;
const FLUSH_MS = 700;
const BATCH = 50;
const MAX_SCALE = 48;
const LABEL_MS = 10_000;
const LABEL_FADE_MS = 1_500;
const OPEN_KEY = "pixel_event_open_session";
const CHANNEL = "pixel-event";

// true: чужі пікселі з'являються в тебе одразу, як їх малюють.
// false: показується лише нік і рамка кольору, а самі пікселі підтягнуться за 30 с.
const LIVE_PIXELS = true;

const BASE_COLORS = [
  "#FFFFFF", "#7A817B", "#151515", "#E0574B",
  "#F28C38", "#F2D14B", "#3E8E5C", "#4CC3C9",
  "#3B76D6", "#8B4FC9", "#E96FA8", "#8A5A3A",
];
const BLANK_RGB: [number, number, number] = [0xe3, 0xe9, 0xe3];

// Кольори поточної теми для полотна (воно малюється не CSS, тож читаємо змінні вручну).
// Результат кешується й оновлюється, коли змінюється тема.
type ThemeColors = { key: string; base: string; border: string; neon: string; paper: string; baseRgb: string };
let themeCache: ThemeColors | null = null;
function getThemeColors(): ThemeColors {
  const root = document.documentElement;
  const key = root.dataset.theme ?? "";
  if (themeCache && themeCache.key === key) return themeCache;
  const cs = getComputedStyle(root);
  const read = (name: string, fallback: string) => {
    const parts = cs.getPropertyValue(name).trim().split(/\s+/);
    return parts.length === 3 && parts.every((x) => x !== "" && !Number.isNaN(Number(x)))
      ? parts.join(",")
      : fallback;
  };
  const base = read("--c-base", "10,15,12");
  themeCache = {
    key,
    base: `rgb(${base})`,
    baseRgb: base,
    border: `rgb(${read("--c-border", "34,48,31")})`,
    neon: `rgb(${read("--c-neon", "140,245,176")})`,
    paper: `rgb(${read("--c-paper", "234,243,236")})`,
  };
  return themeCache;
}

type HSV = { h: number; s: number; v: number };
type View = { scale: number; ox: number; oy: number };
type BoardReply = { t: string | null; d: string; n?: number | null };
type Label = { cell: number; nick: string; color: number; until: number };

// ---------- кольори ----------

function hexToNum(hex: string): number {
  return parseInt(hex.slice(1), 16);
}
function numToHex(n: number): string {
  return "#" + n.toString(16).padStart(6, "0").toUpperCase();
}
function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const hh = ((h % 360) + 360) % 360 / 60;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  let r = 0, g = 0, b = 0;
  if (hh < 1) [r, g, b] = [c, x, 0];
  else if (hh < 2) [r, g, b] = [x, c, 0];
  else if (hh < 3) [r, g, b] = [0, c, x];
  else if (hh < 4) [r, g, b] = [0, x, c];
  else if (hh < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = v - c;
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
function rgbToNum(r: number, g: number, b: number): number {
  return (r << 16) | (g << 8) | b;
}
function numToHsv(n: number, prevHue: number): HSV {
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = prevHue;
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d + 6) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

function bresenham(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cb: (x: number, y: number) => void
) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    cb(x0, y0);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

// ---------- банер у згорнутому вигляді ----------

const HEART = [
  ".##...##.",
  "####.####",
  "#########",
  "#########",
  ".#######.",
  "..#####..",
  "...###...",
  "....#....",
];
const MINI_COLORS = ["#E0574B", "#F2D14B", "#6FD69A", "#3B76D6", "#E96FA8", "#F28C38"];

function PixelBanner({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-expanded={false}
      className="group flex w-full items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-2.5 text-left transition hover:border-chalk"
    >
      <style>{`
        @keyframes pxe-blink { 0%, 100% { opacity: .2 } 50% { opacity: 1 } }
        .pxe-cell { animation: pxe-blink 2.4s steps(2, jump-none) infinite; }
        @media (prefers-reduced-motion: reduce) { .pxe-cell { animation: none; opacity: 1 } }
      `}</style>

      <svg
        width={HEART[0].length * 5}
        height={HEART.length * 5}
        viewBox={`0 0 ${HEART[0].length} ${HEART.length}`}
        shapeRendering="crispEdges"
        aria-hidden="true"
        className="shrink-0"
      >
        {HEART.flatMap((row, y) =>
          row.split("").map((ch, x) =>
            ch === "#" ? (
              <rect
                key={`${x}-${y}`}
                x={x}
                y={y}
                width={1}
                height={1}
                style={{ fill: x + y < 4 ? "rgb(var(--c-neon))" : "rgb(var(--c-mint))" }}
              />
            ) : null
          )
        )}
      </svg>

      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 font-display text-base text-paper">
          Піксель-арт
        </p>
        <p className="truncate text-xs text-muted">Одне поле на всіх. Залиш свій піксель.</p>
      </div>

      <div className="grid shrink-0 grid-cols-6 gap-[3px]" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span
            key={i}
            className="pxe-cell block h-2.5 w-2.5"
            style={{
              backgroundColor: MINI_COLORS[(i * 5 + 2) % MINI_COLORS.length],
              animationDelay: `${((i * 7) % 12) * 0.2}s`,
            }}
          />
        ))}
      </div>

      <span className="shrink-0 text-xs text-mint group-hover:underline">Відкрити</span>
    </button>
  );
}

// ---------- колірне колесо ----------

const WHEEL = 124;

function ColorWheel({ hsv, onChange }: { hsv: HSV; onChange: (h: number, s: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dragging = useRef(false);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(WHEEL * dpr);
    c.width = px;
    c.height = px;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const d = ctx.createImageData(px, px);
    const R = px / 2;
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        const dx = x + 0.5 - R;
        const dy = y + 0.5 - R;
        const dist = Math.hypot(dx, dy);
        const k = (y * px + x) * 4;
        if (dist > R) continue;
        const h = (Math.atan2(dy, dx) * 180) / Math.PI;
        const [r, g, b] = hsvToRgb(h, Math.min(1, dist / (R - 1)), hsv.v);
        d.data[k] = r;
        d.data[k + 1] = g;
        d.data[k + 2] = b;
        d.data[k + 3] = Math.max(0, Math.min(255, (R - dist) * 255));
      }
    }
    ctx.putImageData(d, 0, 0);

    // маркер обраного кольору
    const ang = (hsv.h * Math.PI) / 180;
    const mx = R + Math.cos(ang) * hsv.s * (R - 1);
    const my = R + Math.sin(ang) * hsv.s * (R - 1);
    ctx.lineWidth = 2 * dpr;
    ctx.strokeStyle = "#151515";
    ctx.beginPath();
    ctx.arc(mx, my, 5 * dpr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.5 * dpr;
    ctx.strokeStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(mx, my, 5 * dpr, 0, Math.PI * 2);
    ctx.stroke();
  }, [hsv.h, hsv.s, hsv.v]);

  function pick(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - r.left - r.width / 2;
    const dy = e.clientY - r.top - r.height / 2;
    const h = (Math.atan2(dy, dx) * 180) / Math.PI;
    const s = Math.min(1, Math.hypot(dx, dy) / (r.width / 2));
    onChange(((h % 360) + 360) % 360, s);
  }

  return (
    <canvas
      ref={ref}
      aria-label="Колірне колесо"
      className="touch-none select-none rounded-full"
      style={{ width: WHEEL, height: WHEEL, cursor: "crosshair" }}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => dragging.current && pick(e)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    />
  );
}

function BrightnessSlider({ hsv, onChange }: { hsv: HSV; onChange: (v: number) => void }) {
  const dragging = useRef(false);
  const full = hsvToRgb(hsv.h, hsv.s, 1);

  function pick(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    onChange(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
  }

  return (
    <div
      role="slider"
      aria-label="Яскравість"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(hsv.v * 100)}
      className="relative h-4 touch-none select-none rounded-full border border-border"
      style={{
        width: WHEEL,
        background: `linear-gradient(to right, #000, rgb(${full[0]},${full[1]},${full[2]}))`,
      }}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => dragging.current && pick(e)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <span
        className="pointer-events-none absolute top-1/2 h-5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm border-2 border-white bg-base/60"
        style={{ left: `${hsv.v * 100}%` }}
      />
    </div>
  );
}

// ---------- головний компонент ----------

export default function PixelEvent() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [color, setColor] = useState<number>(hexToNum("#E0574B"));
  const [hsv, setHsv] = useState<HSV>(() => numToHsv(hexToNum("#E0574B"), 0));
  const [hexText, setHexText] = useState("#E0574B");
  const [mode, setMode] = useState<"draw" | "move">("draw");
  const [msg, setMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(POLL_MS / 1000);
  const [hover, setHover] = useState<string>("");
  const [canvasH, setCanvasH] = useState(360);
  const [stored, setStored] = useState<number | null>(null); // скільки пікселів у базі
  const [unsaved, setUnsaved] = useState(0); // скільки ще не дійшло до бази
  const [loadError, setLoadError] = useState<string | null>(null);

  const sbRef = useRef<ReturnType<typeof createClient> | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const pixels = useRef<Uint32Array>(new Uint32Array(SIZE * SIZE).fill(EMPTY));
  const off = useRef<HTMLCanvasElement | null>(null);
  const offCtx = useRef<CanvasRenderingContext2D | null>(null);
  const img = useRef<ImageData | null>(null);

  const view = useRef<View>({ scale: 1, ox: 0, oy: 0 });
  const box = useRef({ w: 0, h: 0 });
  const interacted = useRef(false);
  const raf = useRef(0);
  const hoverCell = useRef<number | null>(null);

  const pending = useRef(new Map<number, number>());
  const inflight = useRef(new Map<number, number>());
  const flushing = useRef(false);
  const failStreak = useRef(0);
  const tokenRef = useRef<string | null>(null);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSince = useRef<string | null>(null);
  const nextPollAt = useRef(0);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; cx: number; cy: number } | null>(null);
  const painting = useRef(false);
  const lastCell = useRef<number | null>(null);

  // живі ніки
  const labels = useRef(new Map<string, Label>());
  const me = useRef<{ id: string | null; nick: string | null }>({ id: null, nick: null });
  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>["channel"]> | null>(null);
  const channelReady = useRef(false);

  const colorRef = useRef(color);
  const modeRef = useRef(mode);
  const statusRef = useRef(status);
  colorRef.current = color;
  modeRef.current = mode;
  statusRef.current = status;

  const getSb = () => {
    if (!sbRef.current) sbRef.current = createClient();
    return sbRef.current;
  };

  // ---------- вибір кольору ----------

  function chooseFromSwatch(hex: string) {
    const n = hexToNum(hex);
    setColor(n);
    setHsv((prev) => numToHsv(n, prev.h));
    setHexText(numToHex(n));
    setMode("draw");
  }

  function chooseFromWheel(h: number, s: number, v: number) {
    const [r, g, b] = hsvToRgb(h, s, v);
    const n = rgbToNum(r, g, b);
    setHsv({ h, s, v });
    setColor(n);
    setHexText(numToHex(n));
    setMode("draw");
  }

  function onHexInput(text: string) {
    setHexText(text);
    const m = /^#?([0-9a-fA-F]{6})$/.exec(text.trim());
    if (!m) return;
    const n = parseInt(m[1], 16);
    setColor(n);
    setHsv((prev) => numToHsv(n, prev.h));
    setMode("draw");
  }

  // ---------- малювання на екрані ----------

  const draw = useCallback(() => {
    const c = canvasRef.current;
    const o = off.current;
    if (!c || !o) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { w, h } = box.current;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    const v = view.current;

    const th = getThemeColors();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = th.base;
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;

    const x0 = Math.max(0, Math.floor(-v.ox / v.scale));
    const y0 = Math.max(0, Math.floor(-v.oy / v.scale));
    const x1 = Math.min(SIZE, Math.ceil((w - v.ox) / v.scale));
    const y1 = Math.min(SIZE, Math.ceil((h - v.oy) / v.scale));
    if (x1 > x0 && y1 > y0) {
      ctx.drawImage(
        o,
        x0, y0, x1 - x0, y1 - y0,
        v.ox + x0 * v.scale, v.oy + y0 * v.scale,
        (x1 - x0) * v.scale, (y1 - y0) * v.scale
      );

      if (v.scale >= 8) {
        ctx.strokeStyle = "rgba(0,0,0,0.14)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = x0; x <= x1; x++) {
          const px = Math.round(v.ox + x * v.scale) + 0.5;
          ctx.moveTo(px, v.oy + y0 * v.scale);
          ctx.lineTo(px, v.oy + y1 * v.scale);
        }
        for (let y = y0; y <= y1; y++) {
          const py = Math.round(v.oy + y * v.scale) + 0.5;
          ctx.moveTo(v.ox + x0 * v.scale, py);
          ctx.lineTo(v.ox + x1 * v.scale, py);
        }
        ctx.stroke();
      }

      const hc = hoverCell.current;
      if (hc !== null && v.scale >= 4 && modeRef.current === "draw") {
        ctx.strokeStyle = th.neon;
        ctx.lineWidth = 2;
        ctx.strokeRect(
          v.ox + (hc % SIZE) * v.scale + 1,
          v.oy + Math.floor(hc / SIZE) * v.scale + 1,
          v.scale - 2,
          v.scale - 2
        );
      }
    }

    ctx.strokeStyle = th.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(v.ox - 0.5, v.oy - 0.5, SIZE * v.scale + 1, SIZE * v.scale + 1);

    // маленькі ніки над пікселями, які зараз малюють інші
    if (labels.current.size > 0) {
      const now = Date.now();
      ctx.font = "600 10px -apple-system, 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      labels.current.forEach((l, key) => {
        const left = l.until - now;
        if (left <= 0) {
          labels.current.delete(key);
          return;
        }
        const cx = v.ox + ((l.cell % SIZE) + 0.5) * v.scale;
        const top = v.oy + Math.floor(l.cell / SIZE) * v.scale;
        if (cx < -60 || cx > w + 60 || top < -30 || top > h + 30) return;

        ctx.globalAlpha = Math.min(1, left / LABEL_FADE_MS);

        if (!LIVE_PIXELS) {
          ctx.strokeStyle = numToHex(l.color);
          ctx.lineWidth = 2;
          ctx.strokeRect(
            cx - v.scale / 2 - 1,
            top - 1,
            Math.max(v.scale, 4) + 2,
            Math.max(v.scale, 4) + 2
          );
        }

        const bw = ctx.measureText(l.nick).width + 8;
        const bh = 14;
        const bx = Math.min(w - bw - 2, Math.max(2, cx - bw / 2));
        let by = top - bh - 3;
        if (by < 2) by = top + Math.max(v.scale, 4) + 3;
        ctx.fillStyle = `rgba(${th.baseRgb},0.88)`;
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = th.paper;
        ctx.fillText(l.nick, bx + bw / 2, by + bh / 2 + 0.5);
        ctx.globalAlpha = 1;
      });
    }
  }, []);

  const requestDraw = useCallback(() => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      draw();
    });
  }, [draw]);

  const minScale = () => Math.min(box.current.w, box.current.h) / SIZE;

  const clampView = useCallback(() => {
    const v = view.current;
    const { w, h } = box.current;
    const bs = SIZE * v.scale;
    v.ox = bs <= w ? (w - bs) / 2 : Math.min(0, Math.max(w - bs, v.ox));
    v.oy = bs <= h ? (h - bs) / 2 : Math.min(0, Math.max(h - bs, v.oy));
  }, []);

  const fitView = useCallback(() => {
    view.current = { scale: minScale(), ox: 0, oy: 0 };
    clampView();
    requestDraw();
  }, [clampView, requestDraw]);

  const zoomAt = useCallback(
    (factor: number, cx: number, cy: number) => {
      const v = view.current;
      const ns = Math.min(MAX_SCALE, Math.max(minScale(), v.scale * factor));
      const wx = (cx - v.ox) / v.scale;
      const wy = (cy - v.oy) / v.scale;
      v.scale = ns;
      v.ox = cx - wx * ns;
      v.oy = cy - wy * ns;
      interacted.current = true;
      clampView();
      requestDraw();
    },
    [clampView, requestDraw]
  );

  // ---------- дані пікселів ----------

  const setPixelData = useCallback((i: number, c: number) => {
    pixels.current[i] = c;
    const d = img.current;
    if (!d) return;
    const k = i * 4;
    if (c === EMPTY) {
      d.data[k] = BLANK_RGB[0];
      d.data[k + 1] = BLANK_RGB[1];
      d.data[k + 2] = BLANK_RGB[2];
    } else {
      d.data[k] = (c >> 16) & 255;
      d.data[k + 1] = (c >> 8) & 255;
      d.data[k + 2] = c & 255;
    }
    d.data[k + 3] = 255;
  }, []);

  const putPixelOnCanvas = useCallback((i: number) => {
    const ctx = offCtx.current;
    const d = img.current;
    if (!ctx || !d) return;
    ctx.putImageData(d, 0, 0, i % SIZE, Math.floor(i / SIZE), 1, 1);
  }, []);

  // ---------- збереження на сервер ----------

  const loadBoardRef = useRef<(full: boolean) => Promise<void>>(async () => {});

  const flush = useCallback(async () => {
    if (flushTimer.current) {
      clearTimeout(flushTimer.current);
      flushTimer.current = null;
    }
    if (flushing.current || pending.current.size === 0) return;
    flushing.current = true;

    const entries = Array.from(pending.current.entries()).slice(0, BATCH);
    for (const [k, c] of entries) {
      pending.current.delete(k);
      inflight.current.set(k, c);
    }

    const { data, error } = await getSb().rpc("place_pixels", {
      p_xs: entries.map(([k]) => k % SIZE),
      p_ys: entries.map(([k]) => Math.floor(k / SIZE)),
      p_colors: entries.map(([, c]) => c),
    });

    for (const [k] of entries) inflight.current.delete(k);
    flushing.current = false;

    if (error) {
      for (const [k, c] of entries) {
        if (!pending.current.has(k)) pending.current.set(k, c);
      }
      setMsg(`Не вдалося зберегти пікселі (${error.message}). Пробую ще раз…`);
      flushTimer.current = setTimeout(flush, 4000);
      return;
    }

    // Скільки пікселів сервер реально зберіг (він бере їх із початку пачки)
    const accepted = typeof data === "number" ? Math.max(0, Math.min(data, entries.length)) : 0;

    // Повідомляємо інших, хто й де зараз малює (лише те, що збережено)
    if (accepted > 0) {
      const ch = channelRef.current;
      if (ch && channelReady.current && me.current.nick) {
        void ch.send({
          type: "broadcast",
          event: "px",
          payload: {
            u: me.current.id,
            n: me.current.nick,
            p: entries.slice(0, accepted).map(([k, c]) => [k % SIZE, Math.floor(k / SIZE), c]),
          },
        });
      }
    }

    if (accepted < entries.length) {
      // Решту не губимо: повертаємо в чергу й дозберігаємо за мить
      for (const [k, c] of entries.slice(accepted)) {
        if (!pending.current.has(k)) pending.current.set(k, c);
      }
      failStreak.current = accepted === 0 ? failStreak.current + 1 : 0;
      if (failStreak.current >= 6) {
        // сервер уперто відхиляє (наприклад, бан) — припиняємо й повертаємо полю справжній вигляд
        pending.current.clear();
        failStreak.current = 0;
        setMsg("Не вдалося зберегти пікселі. Спробуй пізніше.");
        void loadBoardRef.current(true);
        return;
      }
      setMsg("Малюєш дуже швидко, дозберігаю…");
      flushTimer.current = setTimeout(flush, 2000);
      return;
    }

    failStreak.current = 0;
    setMsg(null);

    if (pending.current.size > 0) {
      flushTimer.current = setTimeout(flush, pending.current.size >= BATCH ? 0 : FLUSH_MS);
    }
  }, []);

  const flushRef = useRef(flush);
  flushRef.current = flush;

  const scheduleFlush = useCallback(() => {
    if (pending.current.size >= BATCH && failStreak.current === 0) {
      void flush();
      return;
    }
    if (!flushTimer.current && !flushing.current) {
      flushTimer.current = setTimeout(flush, FLUSH_MS);
    }
  }, [flush]);

  const paintCell = useCallback(
    (i: number) => {
      if (statusRef.current !== "ready") return;
      const c = colorRef.current;
      if (pixels.current[i] === c) return;
      setPixelData(i, c);
      putPixelOnCanvas(i);
      pending.current.set(i, c);
      scheduleFlush();
      requestDraw();
    },
    [putPixelOnCanvas, requestDraw, scheduleFlush, setPixelData]
  );

  // ---------- завантаження поля ----------

  const loadBoard = useCallback(
    async (full: boolean) => {
      const since = full ? null : lastSince.current;
      const sinceParam = since ? new Date(new Date(since).getTime() - 3000).toISOString() : null;

      const { data, error } = await getSb().rpc("pixel_board_since", { p_since: sinceParam });

      if (error || !data) {
        const why = error?.message ?? "порожня відповідь сервера";
        if (statusRef.current !== "ready") {
          setLoadError(why);
          setStatus("error");
        } else setMsg(`Не вдалося оновити поле (${why}). Спробую ще раз за 30 секунд.`);
        return;
      }
      setLoadError(null);

      const reply = data as BoardReply;
      if (reply.t) lastSince.current = reply.t;

      if (full) {
        for (let i = 0; i < pixels.current.length; i++) {
          if (!pending.current.has(i) && !inflight.current.has(i)) setPixelData(i, EMPTY);
        }
      }

      let parsed = 0;
      if (reply.d) {
        for (const part of reply.d.split(";")) {
          const [xs, ys, cs] = part.split(",");
          const x = Number(xs);
          const y = Number(ys);
          const c = parseInt(cs, 16);
          if (!(x >= 0 && x < SIZE && y >= 0 && y < SIZE && c >= 0 && c <= 0xffffff)) continue;
          const i = y * SIZE + x;
          parsed++;
          if (pending.current.has(i) || inflight.current.has(i)) continue;
          setPixelData(i, c);
        }
      }

      if (typeof reply.n === "number") setStored(reply.n);
      if (full && typeof reply.n === "number") {
        if (reply.n > 0 && parsed === 0) {
          setLoadError("база віддала пікселі, але їх не вдалося розібрати");
          setStatus("error");
          return;
        }
      }

      if (img.current && offCtx.current) offCtx.current.putImageData(img.current, 0, 0);
      if (statusRef.current !== "ready") setStatus("ready");
      requestDraw();
    },
    [requestDraw, setPixelData]
  );
  loadBoardRef.current = loadBoard;

  // ---------- налаштування полотна ----------

  useEffect(() => {
    try {
      if (sessionStorage.getItem(OPEN_KEY) === "1") setOpen(true);
    } catch {
      /* sessionStorage недоступний — лишаємо згорнутим */
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const o = document.createElement("canvas");
    o.width = SIZE;
    o.height = SIZE;
    const octx = o.getContext("2d");
    if (!octx) return;
    off.current = o;
    offCtx.current = octx;
    const d = octx.createImageData(SIZE, SIZE);
    img.current = d;
    for (let i = 0; i < SIZE * SIZE; i++) setPixelData(i, pixels.current[i]);
    octx.putImageData(d, 0, 0);

    function resize() {
      const w = Math.floor(wrap!.clientWidth);
      if (!w) return;
      const h = Math.min(480, Math.max(320, w));
      const dpr = window.devicePixelRatio || 1;
      box.current = { w, h };
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      canvas!.style.height = h + "px";
      setCanvasH(h);
      if (!interacted.current) fitView();
      else {
        clampView();
        requestDraw();
      }
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const r = canvas!.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    }
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      ro.disconnect();
      canvas.removeEventListener("wheel", onWheel);
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [open, fitView, clampView, requestDraw, zoomAt, setPixelData]);

  // завантаження поля, опитування раз на 30 секунд, канал із чужими ніками
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const sb = getSb();
    setStatus("loading");
    lastSince.current = null;
    void loadBoard(true).then(() => {
      if (alive) nextPollAt.current = Date.now() + POLL_MS;
    });
    nextPollAt.current = Date.now() + POLL_MS;

    // токен входу — потрібен, щоб дозберегти пікселі в момент закриття сторінки
    void sb.auth.getSession().then(({ data }) => {
      tokenRef.current = data.session?.access_token ?? null;
    });
    const { data: authSub } = sb.auth.onAuthStateChange((_e, session) => {
      tokenRef.current = session?.access_token ?? null;
    });

    // свій нік (для підпису, коли малюєш)
    void (async () => {
      const uid = await getClientUserId(sb);
      if (!alive || !uid) return;
      me.current.id = uid;
      const { data } = await sb.from("profiles").select("nickname").eq("id", uid).maybeSingle();
      if (alive && data?.nickname) me.current.nick = String(data.nickname).slice(0, 24);
    })();

    // чужі пікселі «наживо»
    const channel = sb
      .channel(CHANNEL, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "px" }, ({ payload }) => {
        if (!payload || typeof payload !== "object") return;
        const nick = typeof payload.n === "string" ? payload.n.replace(/[\u0000-\u001f]/g, "").slice(0, 24) : "";
        const uid = typeof payload.u === "string" ? payload.u.slice(0, 64) : nick;
        if (!nick || !Array.isArray(payload.p)) return;

        let lastIdx: number | null = null;
        let lastCol = 0;
        for (const item of payload.p.slice(0, BATCH)) {
          if (!Array.isArray(item)) continue;
          const [x, y, c] = item as number[];
          if (
            !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(c) ||
            x < 0 || x >= SIZE || y < 0 || y >= SIZE || c < 0 || c > 0xffffff
          ) continue;
          const i = y * SIZE + x;
          lastIdx = i;
          lastCol = c;
          if (LIVE_PIXELS && !pending.current.has(i) && !inflight.current.has(i)) {
            setPixelData(i, c);
            putPixelOnCanvas(i);
          }
        }
        if (lastIdx !== null) {
          labels.current.set(uid, {
            cell: lastIdx,
            nick,
            color: lastCol,
            until: Date.now() + LABEL_MS,
          });
          requestDraw();
        }
      })
      .subscribe((s) => {
        channelReady.current = s === "SUBSCRIBED";
      });
    channelRef.current = channel;

    const tick = setInterval(() => {
      const left = Math.max(0, Math.ceil((nextPollAt.current - Date.now()) / 1000));
      setSecondsLeft(left);
      setUnsaved(pending.current.size + inflight.current.size);
      if (left === 0 && document.visibilityState === "visible" && statusRef.current === "ready") {
        nextPollAt.current = Date.now() + POLL_MS;
        void loadBoard(false);
      }
    }, 1000);

    // плавне згасання ніків, поки вони є
    const fade = setInterval(() => {
      if (labels.current.size > 0) requestDraw();
    }, 250);

    function onVisibility() {
      if (document.visibilityState === "hidden") {
        void flushRef.current();
      } else if (Date.now() >= nextPollAt.current && statusRef.current === "ready") {
        nextPollAt.current = Date.now() + POLL_MS;
        void loadBoard(false);
      }
    }
    // Закриття вкладки: звичайний запит може обірватися, тому все, що ще не
    // збережено, відправляємо запитом із keepalive (браузер доведе його до кінця).
    function onPageHide() {
      const token = tokenRef.current;
      const all = Array.from(pending.current.entries());
      if (!token || all.length === 0) {
        void flushRef.current();
        return;
      }
      const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/place_pixels`;
      for (let i = 0; i < all.length && i < BATCH * 8; i += BATCH) {
        const chunk = all.slice(i, i + BATCH);
        try {
          void fetch(url, {
            method: "POST",
            keepalive: true,
            headers: {
              "Content-Type": "application/json",
              apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              p_xs: chunk.map(([k]) => k % SIZE),
              p_ys: chunk.map(([k]) => Math.floor(k / SIZE)),
              p_colors: chunk.map(([, c]) => c),
            }),
          }).catch(() => {});
        } catch {
          /* нічого не поробиш — сторінка закривається */
        }
      }
      pending.current.clear();
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      alive = false;
      clearInterval(tick);
      clearInterval(fade);
      authSub.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      void flushRef.current(); // дозберігаємо, що лишилось
      channelReady.current = false;
      channelRef.current = null;
      labels.current.clear();
      void sb.removeChannel(channel);
    };
  }, [open, loadBoard, putPixelOnCanvas, requestDraw, setPixelData]);

  // ---------- миша / дотики ----------

  function localPos(e: React.PointerEvent) {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function cellAt(px: number, py: number): number | null {
    const v = view.current;
    const cx = Math.floor((px - v.ox) / v.scale);
    const cy = Math.floor((py - v.oy) / v.scale);
    if (cx < 0 || cy < 0 || cx >= SIZE || cy >= SIZE) return null;
    return cy * SIZE + cx;
  }

  function paintLine(from: number | null, to: number) {
    if (from === null || from === to) {
      paintCell(to);
      return;
    }
    bresenham(from % SIZE, Math.floor(from / SIZE), to % SIZE, Math.floor(to / SIZE), (x, y) =>
      paintCell(y * SIZE + x)
    );
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = localPos(e);
    pointers.current.set(e.pointerId, p);

    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      gesture.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
      };
      painting.current = false;
      lastCell.current = null;
      return;
    }

    if (modeRef.current === "draw") {
      painting.current = true;
      const cell = cellAt(p.x, p.y);
      lastCell.current = cell;
      if (cell !== null) paintCell(cell);
    }
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = localPos(e);
    const prev = pointers.current.get(e.pointerId);

    const hc = cellAt(p.x, p.y);
    if (hc !== hoverCell.current) {
      hoverCell.current = hc;
      setHover(hc === null ? "" : `${hc % SIZE}, ${Math.floor(hc / SIZE)}`);
      requestDraw();
    }

    if (!prev) return;
    pointers.current.set(e.pointerId, p);

    if (pointers.current.size === 2 && gesture.current) {
      const [a, b] = Array.from(pointers.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const g = gesture.current;
      zoomAt(dist / g.dist, cx, cy);
      view.current.ox += cx - g.cx;
      view.current.oy += cy - g.cy;
      clampView();
      gesture.current = { dist, cx, cy };
      requestDraw();
      return;
    }

    if (pointers.current.size !== 1) return;

    if (modeRef.current === "draw") {
      if (!painting.current) return;
      if (hc === null) {
        lastCell.current = null;
        return;
      }
      paintLine(lastCell.current, hc);
      lastCell.current = hc;
    } else {
      interacted.current = true;
      view.current.ox += p.x - prev.x;
      view.current.oy += p.y - prev.y;
      clampView();
      requestDraw();
    }
  }

  function endPointer(e: React.PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(e.pointerId);
    gesture.current = null;
    if (pointers.current.size === 0) {
      painting.current = false;
      lastCell.current = null;
    }
  }

  function onPointerLeave() {
    if (hoverCell.current !== null) {
      hoverCell.current = null;
      setHover("");
      requestDraw();
    }
  }

  // ---------- інтерфейс ----------

  function setOpenSaved(next: boolean) {
    if (!next) void flushRef.current();
    setOpen(next);
    try {
      sessionStorage.setItem(OPEN_KEY, next ? "1" : "0");
    } catch {
      /* ігноруємо */
    }
  }

  function refreshNow() {
    nextPollAt.current = Date.now() + POLL_MS;
    setSecondsLeft(POLL_MS / 1000);
    void flushRef.current();
    void loadBoard(false);
  }

  const btn = "rounded-full border px-3 py-1.5 text-xs transition disabled:opacity-40";

  if (!open) {
    return (
      <section className="mb-5">
        <PixelBanner onOpen={() => setOpenSaved(true)} />
      </section>
    );
  }

  return (
    <section className="mb-5 rounded-2xl border border-border bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base text-paper">Піксель-арт</h2>
        <button
          type="button"
          onClick={() => setOpenSaved(false)}
          className="text-xs text-muted hover:text-paper"
        >
          Згорнути
        </button>
      </div>

      <p className="mt-1 text-xs text-muted">
        Спільне поле 500×500: малюй свої пікселі й замальовуй чужі. Коли хтось малює, над його
        пікселем на кілька секунд з'являється нік.
      </p>

      <div
        ref={wrapRef}
        className="relative mt-2 overflow-hidden rounded-xl border border-border bg-base"
        style={{ height: canvasH }}
      >
        <canvas
          ref={canvasRef}
          className="block w-full touch-none select-none"
          style={{ cursor: mode === "draw" ? "crosshair" : "grab" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onPointerLeave={onPointerLeave}
        />
        {status === "loading" && (
          <div className="absolute inset-0 flex items-center justify-center bg-base/70 text-sm text-muted">
            Завантажую поле…
          </div>
        )}
        {status === "error" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-base/90 p-4 text-center text-sm text-flag">
            <p>
              Не вдалося завантажити поле{loadError ? `: ${loadError}` : ""}. Перевір, що в Supabase
              виконано SQL з файлів schema_stage12 … stage15 (pixel).
            </p>
            <button
              type="button"
              onClick={() => {
                setStatus("loading");
                void loadBoard(true);
              }}
              className={`${btn} border-border text-paper hover:border-chalk`}
            >
              Спробувати ще раз
            </button>
          </div>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setMode("draw")}
          className={`${btn} ${
            mode === "draw"
              ? "border-chalk bg-chalk text-base"
              : "border-border text-paper hover:border-chalk"
          }`}
        >
          Малювати
        </button>
        <button
          type="button"
          onClick={() => setMode("move")}
          className={`${btn} ${
            mode === "move"
              ? "border-chalk bg-chalk text-base"
              : "border-border text-paper hover:border-chalk"
          }`}
        >
          Рухати поле
        </button>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Зменшити"
            onClick={() => zoomAt(1 / 1.6, box.current.w / 2, box.current.h / 2)}
            className={`${btn} border-border text-paper hover:border-chalk`}
          >
            −
          </button>
          <button
            type="button"
            aria-label="Збільшити"
            onClick={() => zoomAt(1.6, box.current.w / 2, box.current.h / 2)}
            className={`${btn} border-border text-paper hover:border-chalk`}
          >
            +
          </button>
          <button
            type="button"
            onClick={() => {
              interacted.current = false;
              fitView();
            }}
            className={`${btn} border-border text-paper hover:border-chalk`}
          >
            Усе поле
          </button>
        </div>
      </div>

      {/* кольори: базові зліва, колесо справа */}
      <div className="mt-3 flex flex-wrap items-start gap-4">
        <div>
          <p className="mb-1.5 text-xs text-muted">Базові кольори</p>
          <div className="grid w-[10.5rem] grid-cols-4 gap-1.5">
            {BASE_COLORS.map((hex) => {
              const selected = color === hexToNum(hex);
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Колір ${hex}`}
                  aria-pressed={selected}
                  onClick={() => chooseFromSwatch(hex)}
                  className={`aspect-square rounded-md border transition ${
                    selected
                      ? "border-neon ring-2 ring-neon ring-offset-1 ring-offset-surface"
                      : "border-border hover:border-muted"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs text-muted">Будь-який колір</p>
          <ColorWheel hsv={hsv} onChange={(h, s) => chooseFromWheel(h, s, hsv.v)} />
          <div className="mt-2">
            <BrightnessSlider hsv={hsv} onChange={(v) => chooseFromWheel(hsv.h, hsv.s, v)} />
          </div>
          <div className="mt-2 flex items-center gap-2" style={{ width: WHEEL }}>
            <span
              className="h-6 w-6 shrink-0 rounded-md border border-border"
              style={{ backgroundColor: numToHex(color) }}
              aria-hidden="true"
            />
            <input
              type="text"
              value={hexText}
              onChange={(e) => onHexInput(e.target.value)}
              spellCheck={false}
              maxLength={7}
              aria-label="Код кольору"
              className="min-w-0 flex-1 rounded-md border border-border bg-base px-2 py-1 text-xs text-paper outline-none focus:border-chalk"
            />
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          {hover ? `Клітинка ${hover}` : "Наведи на поле або торкнись його"}
          {stored !== null && <> · у базі {stored} пікс.</>}
          {unsaved > 0 ? (
            <span className="text-gold"> · не збережено {unsaved}</span>
          ) : (
            <span className="text-mint"> · усе збережено</span>
          )}
        </span>
        <span className="flex items-center gap-2">
          Оновлення через {secondsLeft} с
          <button type="button" onClick={refreshNow} className="text-mint hover:underline">
            Оновити зараз
          </button>
        </span>
      </div>

      {msg && <p className="mt-1.5 text-xs text-gold">{msg}</p>}
    </section>
  );
}
