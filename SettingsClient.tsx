"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ACCENT_ORDER,
  DEFAULT_ZOOM,
  FONT_COOKIE,
  FONT_OPTIONS,
  FX_COOKIE,
  FX_OPTIONS,
  ICONS_COOKIE,
  ICON_STYLES,
  THEMES,
  THEME_COOKIE,
  THEME_MAP,
  ZOOM_COOKIE,
  ZOOM_OPTIONS,
  normalizeZoom,
  type FontId,
  type FxId,
  type IconStyleId,
  type Mode,
} from "@/lib/theme";
import { BellGlyph, ChatGlyph, GearGlyph, HomeGlyph } from "@/components/NavIcons";

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}

function ThemeCard({
  id,
  selected,
  onPick,
}: {
  id: string;
  selected: boolean;
  onPick: (id: string) => void;
}) {
  const t = THEME_MAP[id];
  const k = t.tokens;
  return (
    <button
      type="button"
      onClick={() => onPick(id)}
      aria-pressed={selected}
      aria-label={`${t.label}, ${t.mode === "dark" ? "темна" : "світла"} тема`}
      className={`rounded-2xl border p-1.5 text-left transition ${
        selected ? "border-chalk ring-2 ring-chalk" : "border-border hover:border-muted"
      }`}
    >
      {/* Мініатюра теми: фон, картка й кнопка в кольорах цієї теми */}
      <span
        className="block rounded-xl p-2"
        style={{ backgroundColor: k.base, border: `1px solid ${k.border}` }}
      >
        <span
          className="block rounded-lg p-1.5"
          style={{ backgroundColor: k.surface, border: `1px solid ${k.border}` }}
        >
          <span className="block h-1.5 w-3/4 rounded-full" style={{ backgroundColor: k.paper }} />
          <span className="mt-1 block h-1.5 w-1/2 rounded-full" style={{ backgroundColor: k.muted }} />
          <span
            className="mt-2 block h-3.5 w-9 rounded-full"
            style={{ backgroundColor: k.chalk }}
          />
        </span>
      </span>
      <span className="mt-1.5 flex items-center justify-between px-1 pb-0.5">
        <span className="text-xs font-medium text-paper">{t.label}</span>
        {selected && <span className="text-xs text-mint">✓</span>}
      </span>
    </button>
  );
}

// Картка вибору з назвою й підписом (для фону, значків, шрифту)
function OptionCard({
  selected,
  onPick,
  title,
  hint,
  children,
}: {
  selected: boolean;
  onPick: () => void;
  title: string;
  hint: string;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      className={`rounded-2xl border p-3 text-left transition ${
        selected ? "border-chalk ring-2 ring-chalk" : "border-border hover:border-muted"
      }`}
    >
      {children}
      <span className="flex items-center justify-between">
        <span className="text-sm font-medium text-paper">{title}</span>
        {selected && <span className="text-xs text-mint">✓</span>}
      </span>
      <span className="mt-0.5 block text-xs text-muted">{hint}</span>
    </button>
  );
}

const PREVIEW_GLYPHS = [HomeGlyph, ChatGlyph, BellGlyph, GearGlyph];

export default function SettingsClient({
  initialTheme,
  initialZoom,
  initialFx,
  initialIcons,
  initialFont,
  donateUrl,
  telegramUrl,
}: {
  initialTheme: string;
  initialZoom: number;
  initialFx: FxId;
  initialIcons: IconStyleId;
  initialFont: FontId;
  donateUrl: string;
  telegramUrl: string;
}) {
  const [theme, setTheme] = useState(initialTheme);
  const [zoom, setZoom] = useState(initialZoom);
  const [fx, setFx] = useState<FxId>(initialFx);
  const [icons, setIcons] = useState<IconStyleId>(initialIcons);
  const [font, setFont] = useState<FontId>(initialFont);

  function applyFx(id: FxId) {
    setFx(id);
    document.documentElement.dataset.fx = id;
    setCookie(FX_COOKIE, id);
  }
  function applyIcons(id: IconStyleId) {
    setIcons(id);
    document.documentElement.dataset.icons = id;
    setCookie(ICONS_COOKIE, id);
  }
  function applyFont(id: FontId) {
    setFont(id);
    document.documentElement.dataset.font = id;
    setCookie(FONT_COOKIE, id);
  }

  function applyTheme(id: string) {
    setTheme(id);
    document.documentElement.dataset.theme = id;
    setCookie(THEME_COOKIE, id);
    // колір рядка стану телефона
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((m) => m.setAttribute("content", THEME_MAP[id].tokens.base));
  }

  function applyZoom(value: number) {
    const z = normalizeZoom(value);
    setZoom(z);
    document.documentElement.style.fontSize = `${z}%`;
    setCookie(ZOOM_COOKIE, String(z));
  }

  const idx = ZOOM_OPTIONS.findIndex((z) => z === zoom);
  const smaller = () => applyZoom(idx > 0 ? ZOOM_OPTIONS[idx - 1] : ZOOM_OPTIONS[0]);
  const bigger = () =>
    applyZoom(
      idx >= 0 && idx < ZOOM_OPTIONS.length - 1
        ? ZOOM_OPTIONS[idx + 1]
        : ZOOM_OPTIONS[ZOOM_OPTIONS.length - 1]
    );

  const groups: { mode: Mode; title: string }[] = [
    { mode: "dark", title: "Темні теми" },
    { mode: "light", title: "Світлі теми" },
  ];

  const linkRow =
    "flex items-center justify-between rounded-2xl border border-border bg-surface p-4 transition hover:border-chalk";

  return (
    <div className="flex flex-col gap-8">
      <h1 className="font-display text-3xl text-paper">Налаштування</h1>

      <section>
        <h2 className="mb-1 font-display text-lg text-paper">Тема</h2>
        <p className="mb-3 text-sm text-muted">
          Обери колір і режим. Зміна одразу застосовується й запам'ятовується на цьому пристрої.
        </p>
        {groups.map((g) => (
          <div key={g.mode} className="mb-4">
            <p className="mb-2 text-sm font-medium text-muted">{g.title}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ACCENT_ORDER.map((a) => {
                const id = `${a}-${g.mode}`;
                return (
                  <ThemeCard key={id} id={id} selected={theme === id} onPick={applyTheme} />
                );
              })}
            </div>
          </div>
        ))}
        <p className="text-xs text-muted">Усього тем: {THEMES.length}.</p>
      </section>

      <section>
        <h2 className="mb-1 font-display text-lg text-paper">Фон</h2>
        <p className="mb-3 text-sm text-muted">
          Тиха анімація за контентом. Колір підлаштовується під тему. Якщо в телефоні вимкнені
          анімації, фон стоїть на місці.
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {FX_OPTIONS.map((o) => (
            <OptionCard
              key={o.id}
              selected={fx === o.id}
              onPick={() => applyFx(o.id)}
              title={o.label}
              hint={o.hint}
            />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-1 font-display text-lg text-paper">Значки внизу</h2>
        <p className="mb-3 text-sm text-muted">Вигляд кнопок нижнього меню.</p>
        <div className="grid grid-cols-2 gap-2">
          {ICON_STYLES.map((o) => (
            <OptionCard
              key={o.id}
              selected={icons === o.id}
              onPick={() => applyIcons(o.id)}
              title={o.label}
              hint={o.hint}
            >
              <span className="ni-prev mb-3 flex items-center justify-between" data-ipreview={o.id}>
                {PREVIEW_GLYPHS.map((G, i) => (
                  <span key={i} className="ni-item" data-active={i === 0}>
                    <span className="ni-box">
                      <G />
                    </span>
                  </span>
                ))}
              </span>
            </OptionCard>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-1 font-display text-lg text-paper">Шрифт</h2>
        <p className="mb-3 text-sm text-muted">Квадратний шрифт або класичний, як було раніше.</p>
        <div className="grid grid-cols-2 gap-2">
          {FONT_OPTIONS.map((o) => (
            <OptionCard
              key={o.id}
              selected={font === o.id}
              onPick={() => applyFont(o.id)}
              title={o.label}
              hint={o.hint}
            >
              <span
                className="mb-1 block text-2xl text-paper"
                style={{
                  fontFamily:
                    o.id === "square" ? "var(--f-russo), 'Arial Black', sans-serif" : "Georgia, serif",
                }}
              >
                Шкільна дошка
              </span>
              <span
                className="mb-2 block text-sm text-muted"
                style={{
                  fontFamily:
                    o.id === "square"
                      ? "var(--f-rubik), sans-serif"
                      : "-apple-system, 'Segoe UI', sans-serif",
                }}
              >
                Привіт! Це приклад тексту.
              </span>
            </OptionCard>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-1 font-display text-lg text-paper">Масштаб</h2>
        <p className="mb-3 text-sm text-muted">
          Збільшує або зменшує текст і весь інтерфейс сайту.
        </p>

        <div className="rounded-2xl border border-border bg-surface p-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={smaller}
              disabled={zoom <= ZOOM_OPTIONS[0]}
              aria-label="Зменшити масштаб"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surfaceRaised text-lg font-semibold text-paper transition hover:border-chalk disabled:opacity-40"
            >
              A−
            </button>
            <div className="flex-1 text-center">
              <p className="font-display text-2xl text-paper">{zoom}%</p>
              <p className="text-xs text-muted">
                {zoom === DEFAULT_ZOOM ? "стандартний" : zoom < DEFAULT_ZOOM ? "дрібніше" : "крупніше"}
              </p>
            </div>
            <button
              type="button"
              onClick={bigger}
              disabled={zoom >= ZOOM_OPTIONS[ZOOM_OPTIONS.length - 1]}
              aria-label="Збільшити масштаб"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surfaceRaised text-xl font-semibold text-paper transition hover:border-chalk disabled:opacity-40"
            >
              A+
            </button>
          </div>

          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {ZOOM_OPTIONS.map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => applyZoom(z)}
                aria-pressed={zoom === z}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  zoom === z
                    ? "border-chalk bg-chalk text-base"
                    : "border-border text-paper hover:border-chalk"
                }`}
              >
                {z}%
              </button>
            ))}
          </div>

          <p className="mt-4 rounded-xl bg-surfaceRaised p-3 text-sm text-paper">
            Так виглядатиме текст на сайті. Масштаб діє на всіх сторінках.
          </p>
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-display text-lg text-paper">Розділи</h2>
        <div className="flex flex-col gap-2">
          <Link href="/stats" className={linkRow}>
            <span className="text-paper">Статистика сайту</span>
            <span className="text-mint">→</span>
          </Link>
          <Link href="/about" className={linkRow}>
            <span className="text-paper">Про сайт</span>
            <span className="text-mint">→</span>
          </Link>
          <a href={donateUrl} target="_blank" rel="noopener noreferrer" className={linkRow}>
            <span className="text-paper">Підтримати проєкт</span>
            <span className="text-mint">↗</span>
          </a>
          <a href={telegramUrl} target="_blank" rel="noopener noreferrer" className={linkRow}>
            <span className="text-paper">Telegram-канал</span>
            <span className="text-mint">↗</span>
          </a>
        </div>
      </section>
    </div>
  );
}
