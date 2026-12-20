"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// Івент «Піксель-арт»: спільне поле 500×500, яке малюють усі разом.
//
// - Клік/дотик ставить піксель вибраним кольором; можна замальовувати чужі.
// - Пікселі з'являються в тебе одразу, а на сервер йдуть пачками (раз на ~0.7 с),
//   тому кліки не гальмують. Все зберігається в базі — після виходу з сайту
//   поле лишається таким самим.
// - Чужі зміни підтягуються кожні 30 секунд (лише те, що змінилось).
// - Масштаб: колесо миші, кнопки + / −, щипок двома пальцями.

const SIZE = 500;
const EMPTY = 255;
const POLL_MS = 30_000;
const FLUSH_MS = 700;
const BATCH = 50;
const MAX_SCALE = 48;
const OPEN_KEY = "pixel_event_open";

const PALETTE = [
  "#FFFFFF", "#C4C9C4", "#7A817B", "#151515",
  "#E0574B", "#F28C38", "#F2D14B", "#9BD84E",
  "#3E8E5C", "#1F5A3A", "#4CC3C9", "#3B76D6",
  "#27348B", "#8B4FC9", "#E96FA8", "#8A5A3A",
];
const BLANK = "#E3E9E3";

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const PAL_RGB = PALETTE.map(hexToRgb);
const BLANK_RGB = hexToRgb(BLANK);

type View = { scale: number; ox: number; oy: number };
type BoardReply = { t: string | null; d: string };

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

export default function PixelEvent() {
  const [open, setOpen] = useState(true);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [color, setColor] = useState(4);
  const [mode, setMode] = useState<"draw" | "move">("draw");
  const [msg, setMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(POLL_MS / 1000);
  const [hover, setHover] = useState<string>("");
  const [canvasH, setCanvasH] = useState(360);

  const sbRef = useRef<ReturnType<typeof createClient> | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const pixels = useRef<Uint8Array>(new Uint8Array(SIZE * SIZE).fill(EMPTY));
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
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSince = useRef<string | null>(null);
  const nextPollAt = useRef(0);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; cx: number; cy: number } | null>(null);
  const painting = useRef(false);
  const lastCell = useRef<number | null>(null);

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

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0A0F0C";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;

    // видима частина поля в клітинках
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

      // сітка, коли клітинки достатньо великі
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

      // підсвітка клітинки під курсором
      const hc = hoverCell.current;
      if (hc !== null && v.scale >= 4 && modeRef.current === "draw") {
        const hx = hc % SIZE;
        const hy = Math.floor(hc / SIZE);
        ctx.strokeStyle = "#8CF5B0";
        ctx.lineWidth = 2;
        ctx.strokeRect(
          v.ox + hx * v.scale + 1,
          v.oy + hy * v.scale + 1,
          v.scale - 2,
          v.scale - 2
        );
      }
    }

    // рамка поля
    ctx.strokeStyle = "#22301F";
    ctx.lineWidth = 1;
    ctx.strokeRect(v.ox - 0.5, v.oy - 0.5, SIZE * v.scale + 1, SIZE * v.scale + 1);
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
    const bw = SIZE * v.scale;
    const bh = SIZE * v.scale;
    v.ox = bw <= w ? (w - bw) / 2 : Math.min(0, Math.max(w - bw, v.ox));
    v.oy = bh <= h ? (h - bh) / 2 : Math.min(0, Math.max(h - bh, v.oy));
  }, []);

  const fitView = useCallback(() => {
    const s = minScale();
    view.current = { scale: s, ox: 0, oy: 0 };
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
    const rgb = c === EMPTY ? BLANK_RGB : PAL_RGB[c];
    const k = i * 4;
    d.data[k] = rgb[0];
    d.data[k + 1] = rgb[1];
    d.data[k + 2] = rgb[2];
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
      // повертаємо в чергу й пробуємо ще раз трохи згодом
      for (const [k, c] of entries) {
        if (!pending.current.has(k)) pending.current.set(k, c);
      }
      setMsg("Не вдалося зберегти пікселі, пробую ще раз…");
      flushTimer.current = setTimeout(flush, 4000);
      return;
    }

    if ((data as number) < entries.length) {
      setMsg("Забагато пікселів за хвилину — частину не збережено. Зачекай трохи.");
      void loadBoardRef.current(true); // повертаємо полю справжній вигляд
    } else {
      setMsg(null);
    }

    if (pending.current.size > 0) {
      flushTimer.current = setTimeout(flush, pending.current.size >= BATCH ? 0 : FLUSH_MS);
    }
  }, []);

  const flushRef = useRef(flush);
  flushRef.current = flush;

  const scheduleFlush = useCallback(() => {
    if (pending.current.size >= BATCH) {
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
        if (statusRef.current !== "ready") setStatus("error");
        else setMsg("Не вдалося оновити поле. Спробую ще раз за 30 секунд.");
        return;
      }

      const reply = data as BoardReply;
      if (reply.t) lastSince.current = reply.t;

      if (full) {
        // повне завантаження: спочатку чистимо все, окрім того, що ще не збережено
        for (let i = 0; i < pixels.current.length; i++) {
          if (!pending.current.has(i) && !inflight.current.has(i)) setPixelData(i, EMPTY);
        }
      }

      if (reply.d) {
        const parts = reply.d.split(";");
        for (const part of parts) {
          const [xs, ys, cs] = part.split(",");
          const x = Number(xs);
          const y = Number(ys);
          const c = Number(cs);
          if (!(x >= 0 && x < SIZE && y >= 0 && y < SIZE && c >= 0 && c < PALETTE.length)) continue;
          const i = y * SIZE + x;
          if (pending.current.has(i) || inflight.current.has(i)) continue; // свої несохранені — не чіпаємо
          setPixelData(i, c);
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
      if (localStorage.getItem(OPEN_KEY) === "0") setOpen(false);
    } catch {
      /* localStorage недоступний — лишаємо відкритим */
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    // «глибоке» полотно 500×500, на якому лежать усі пікселі
    const o = document.createElement("canvas");
    o.width = SIZE;
    o.height = SIZE;
    const octx = o.getContext("2d");
    if (!octx) return;
    off.current = o;
    offCtx.current = octx;
    const d = octx.createImageData(SIZE, SIZE);
    img.current = d;
    for (let i = 0; i < SIZE * SIZE; i++) {
      const rgb = pixels.current[i] === EMPTY ? BLANK_RGB : PAL_RGB[pixels.current[i]];
      d.data[i * 4] = rgb[0];
      d.data[i * 4 + 1] = rgb[1];
      d.data[i * 4 + 2] = rgb[2];
      d.data[i * 4 + 3] = 255;
    }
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

    // колесо миші: масштаб до курсора (потрібен non-passive слухач)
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
  }, [open, fitView, clampView, requestDraw, zoomAt]);

  // перше завантаження + опитування кожні 30 секунд
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setStatus("loading");
    lastSince.current = null;
    void loadBoard(true).then(() => {
      if (alive) nextPollAt.current = Date.now() + POLL_MS;
    });
    nextPollAt.current = Date.now() + POLL_MS;

    const tick = setInterval(() => {
      const left = Math.max(0, Math.ceil((nextPollAt.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0 && document.visibilityState === "visible" && statusRef.current === "ready") {
        nextPollAt.current = Date.now() + POLL_MS;
        void loadBoard(false);
      }
    }, 1000);

    function onVisibility() {
      if (document.visibilityState === "hidden") {
        void flushRef.current();
      } else if (Date.now() >= nextPollAt.current && statusRef.current === "ready") {
        nextPollAt.current = Date.now() + POLL_MS;
        void loadBoard(false);
      }
    }
    function onPageHide() {
      void flushRef.current();
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      alive = false;
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      void flushRef.current(); // перехід на іншу сторінку: дозберігаємо, що лишилось
    };
  }, [open, loadBoard]);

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

    // координати під курсором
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

  function toggleOpen() {
    const next = !open;
    if (!next) void flushRef.current();
    setOpen(next);
    try {
      localStorage.setItem(OPEN_KEY, next ? "1" : "0");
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

  const btn =
    "rounded-full border px-3 py-1.5 text-xs transition disabled:opacity-40";

  return (
    <section className="mb-5 rounded-2xl border border-border bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-base text-paper">Піксель-арт</h2>
          <span className="rounded-full border border-gold/40 px-2 py-0.5 text-[10px] text-gold">
            тест
          </span>
        </div>
        <button
          type="button"
          onClick={toggleOpen}
          className="text-xs text-muted hover:text-paper"
        >
          {open ? "Згорнути" : "Розгорнути"}
        </button>
      </div>

      {open && (
        <>
          <p className="mt-1 text-xs text-muted">
            Спільне поле 500×500: малюй свої пікселі й замальовуй чужі. Нові зміни інших
            підтягуються кожні 30 секунд.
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
                  Не вдалося завантажити поле. Перевір, що в Supabase виконано SQL з файлу
                  schema_stage12_pixel_event.sql.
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

          <div className="mt-2 grid grid-cols-8 gap-1.5">
            {PALETTE.map((hex, i) => (
              <button
                key={hex}
                type="button"
                aria-label={`Колір ${i + 1}`}
                aria-pressed={color === i}
                onClick={() => {
                  setColor(i);
                  setMode("draw");
                }}
                className={`aspect-square rounded-md border transition ${
                  color === i
                    ? "border-neon ring-2 ring-neon ring-offset-1 ring-offset-surface"
                    : "border-border hover:border-muted"
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>
              {hover ? `Клітинка ${hover}` : "Наведи на поле або торкнись його"}
            </span>
            <span className="flex items-center gap-2">
              Оновлення через {secondsLeft} с
              <button
                type="button"
                onClick={refreshNow}
                className="text-mint hover:underline"
              >
                Оновити зараз
              </button>
            </span>
          </div>

          {msg && <p className="mt-1.5 text-xs text-gold">{msg}</p>}
        </>
      )}
    </section>
  );
}
