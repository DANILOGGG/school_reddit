// Теми сайту: колір (акцент) × режим (темна / світла).
// Єдине джерело правди: з цього файлу генерується CSS-змінні (див. themeCss),
// а Tailwind бере кольори зі змінних (tailwind.config.js). Тож щоб додати нову
// тему або підправити колір, достатньо змінити цей файл.

export type Mode = "dark" | "light";
export type AccentId = "green" | "white" | "black" | "yellow" | "purple" | "blue" | "red";

export type ThemeTokens = {
  base: string; // фон сторінки
  surface: string; // картки
  surfaceRaised: string; // піднесені елементи
  border: string;
  moss: string; // дуже м'який відтінок акценту (фони іконок, чипів)
  forest: string; // середній відтінок акценту (виділення тексту)
  chalk: string; // головний акцент: кнопки, рамки
  mint: string; // акцент для тексту й посилань
  neon: string; // найяскравіший акцент
  paper: string; // основний текст
  muted: string; // другорядний текст
  flag: string; // помилки, видалення
  gold: string; // попередження
};

export type ThemeDef = {
  id: string;
  accent: AccentId;
  mode: Mode;
  label: string; // назва кольору: «Жовта»
  tokens: ThemeTokens;
};

export const ACCENT_LABELS: Record<AccentId, string> = {
  green: "Зелена",
  white: "Біла",
  black: "Чорна",
  yellow: "Жовта",
  purple: "Фіолетова",
  blue: "Синя",
  red: "Червона",
};

export const ACCENT_ORDER: AccentId[] = ["green", "white", "black", "yellow", "purple", "blue", "red"];

// ---------- допоміжне ----------

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}
// t = 0 — колір a, t = 1 — колір b
function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

// ---------- палітри ----------

type Bg = { base: string; surface: string; surfaceRaised: string; border: string };
type Acc = { chalk: string; mint: string; neon: string };

// Темні фони (зелена тема — точно такі, як були на сайті)
const DARK_BG: Record<AccentId, Bg> = {
  green: { base: "#0A0F0C", surface: "#10170F", surfaceRaised: "#151E14", border: "#22301F" },
  white: { base: "#0E0F10", surface: "#161718", surfaceRaised: "#1E2022", border: "#2F3236" },
  black: { base: "#000000", surface: "#0A0A0A", surfaceRaised: "#141414", border: "#262626" },
  yellow: { base: "#0F0E08", surface: "#17150C", surfaceRaised: "#1F1C10", border: "#343018" },
  purple: { base: "#0D0A14", surface: "#151120", surfaceRaised: "#1D182B", border: "#2F2742" },
  blue: { base: "#090E16", surface: "#0F1623", surfaceRaised: "#16202F", border: "#25344A" },
  red: { base: "#140A0A", surface: "#1D1111", surfaceRaised: "#271818", border: "#432525" },
};
const DARK_ACC: Record<AccentId, Acc> = {
  green: { chalk: "#3E8E5C", mint: "#6FD69A", neon: "#8CF5B0" },
  white: { chalk: "#E6E8EA", mint: "#FFFFFF", neon: "#FFFFFF" },
  black: { chalk: "#8B9096", mint: "#C5C9CE", neon: "#FFFFFF" },
  yellow: { chalk: "#D4A62A", mint: "#F0CB5E", neon: "#FBE08A" },
  purple: { chalk: "#9B7BEA", mint: "#BCA6F7", neon: "#D8CCFB" },
  blue: { chalk: "#4C94F0", mint: "#8DBBF8", neon: "#BBD7FC" },
  red: { chalk: "#E5675B", mint: "#F09A91", neon: "#F8C2BC" },
};

// Світлі фони: base — тло сторінки, surface — білі картки
const LIGHT_BG: Record<AccentId, Bg> = {
  green: { base: "#F3F6F4", surface: "#FFFFFF", surfaceRaised: "#EAF0EC", border: "#D5DED8" },
  white: { base: "#FFFFFF", surface: "#F5F6F7", surfaceRaised: "#ECEEF0", border: "#DDE0E4" },
  black: { base: "#F2F2F2", surface: "#FFFFFF", surfaceRaised: "#E4E4E4", border: "#CFCFCF" },
  yellow: { base: "#FBF8EC", surface: "#FFFFFF", surfaceRaised: "#F5EFD6", border: "#E6DDB8" },
  purple: { base: "#F6F3FC", surface: "#FFFFFF", surfaceRaised: "#EEE8F8", border: "#DDD3EE" },
  blue: { base: "#F1F6FD", surface: "#FFFFFF", surfaceRaised: "#E5EDF9", border: "#CFDCEF" },
  red: { base: "#FDF3F2", surface: "#FFFFFF", surfaceRaised: "#F9E4E2", border: "#EBCFCC" },
};
// У світлих темах на кнопках акценту текст білий (text-base), тому chalk темний
const LIGHT_ACC: Record<AccentId, Acc> = {
  green: { chalk: "#2C7A4B", mint: "#1F6A3E", neon: "#14532D" },
  white: { chalk: "#475569", mint: "#334155", neon: "#1E293B" },
  black: { chalk: "#111111", mint: "#111111", neon: "#000000" },
  yellow: { chalk: "#A16207", mint: "#854D0E", neon: "#713F12" },
  purple: { chalk: "#7C3AED", mint: "#6D28D9", neon: "#5B21B6" },
  blue: { chalk: "#2563EB", mint: "#1D4ED8", neon: "#1E40AF" },
  red: { chalk: "#DC2626", mint: "#B91C1C", neon: "#991B1B" },
};

function build(accent: AccentId, mode: Mode): ThemeDef {
  const bg = mode === "dark" ? DARK_BG[accent] : LIGHT_BG[accent];
  const acc = mode === "dark" ? DARK_ACC[accent] : LIGHT_ACC[accent];

  let moss: string;
  let forest: string;
  if (accent === "green" && mode === "dark") {
    moss = "#1F3D2B"; // як було на сайті
    forest = "#2C5F3E";
  } else if (mode === "dark") {
    moss = mix(bg.base, acc.chalk, 0.28);
    forest = mix(bg.base, acc.chalk, 0.5);
  } else {
    moss = mix(bg.base, acc.chalk, 0.12);
    forest = mix(bg.base, acc.chalk, 0.28);
  }

  const dark = mode === "dark";
  return {
    id: `${accent}-${mode}`,
    accent,
    mode,
    label: ACCENT_LABELS[accent],
    tokens: {
      ...bg,
      ...acc,
      moss,
      forest,
      paper: dark ? (accent === "green" ? "#EAF3EC" : "#EEF0F2") : "#14181B",
      muted: dark ? (accent === "green" ? "#8FA396" : "#9AA0A6") : accent === "green" ? "#5E6F64" : "#5F666D",
      flag: dark ? "#E0574B" : "#D13B2E",
      gold: dark ? "#E0B84B" : "#B7791F",
    },
  };
}

export const THEMES: ThemeDef[] = [
  ...ACCENT_ORDER.map((a) => build(a, "dark")),
  ...ACCENT_ORDER.map((a) => build(a, "light")),
];

export const THEME_MAP: Record<string, ThemeDef> = Object.fromEntries(THEMES.map((t) => [t.id, t]));
export const DEFAULT_THEME = "green-dark";

// ---------- CSS ----------

const TOKEN_VARS: [keyof ThemeTokens, string][] = [
  ["base", "--c-base"],
  ["surface", "--c-surface"],
  ["surfaceRaised", "--c-surfaceRaised"],
  ["border", "--c-border"],
  ["moss", "--c-moss"],
  ["forest", "--c-forest"],
  ["chalk", "--c-chalk"],
  ["mint", "--c-mint"],
  ["neon", "--c-neon"],
  ["paper", "--c-paper"],
  ["muted", "--c-muted"],
  ["flag", "--c-flag"],
  ["gold", "--c-gold"],
];

// Змінні зберігаються як «r g b», щоб працювали прозорості Tailwind (bg-base/70).
export function themeCss(): string {
  return THEMES.map((t) => {
    const vars = TOKEN_VARS.map(([key, name]) => {
      const [r, g, b] = hexToRgb(t.tokens[key]);
      return `${name}:${r} ${g} ${b}`;
    }).join(";");
    return `html[data-theme="${t.id}"]{${vars};color-scheme:${t.mode}}`;
  }).join("\n");
}

// ---------- збережені налаштування (cookie) ----------

export const THEME_COOKIE = "theme";
export const ZOOM_COOKIE = "zoom";
export const ZOOM_OPTIONS = [85, 100, 115, 130, 150] as const;
export const DEFAULT_ZOOM = 100;

export function normalizeTheme(value: string | undefined | null): string {
  return value && THEME_MAP[value] ? value : DEFAULT_THEME;
}

export function normalizeZoom(value: string | number | undefined | null): number {
  const n = typeof value === "number" ? value : parseInt(value ?? "", 10);
  if (!Number.isFinite(n)) return DEFAULT_ZOOM;
  return Math.min(160, Math.max(80, Math.round(n)));
}

// ---------- фон, значки, шрифт ----------

export const FX_COOKIE = "fx";
export const ICONS_COOKIE = "icons";
export const FONT_COOKIE = "font";

export const FX_OPTIONS = [
  { id: "aurora", label: "Сяйво", hint: "м'які кольорові плями пливуть повільно" },
  { id: "pixels", label: "Пікселі", hint: "маленькі квадрати підпливають угору" },
  { id: "grid", label: "Сітка", hint: "тонка сітка, що ледь рухається" },
  { id: "stars", label: "Зорі", hint: "точки, що тихо мерехтять" },
  { id: "none", label: "Без фону", hint: "рівний колір, без анімації" },
] as const;
export type FxId = (typeof FX_OPTIONS)[number]["id"];
export const DEFAULT_FX: FxId = "aurora";

export const ICON_STYLES = [
  { id: "tile", label: "Плитки", hint: "кожен значок у своєму квадраті" },
  { id: "duo", label: "Дует", hint: "контур із м'якою заливкою" },
  { id: "solid", label: "Суцільні", hint: "повністю зафарбовані" },
  { id: "line", label: "Контур", hint: "тонкі лінії" },
] as const;
export type IconStyleId = (typeof ICON_STYLES)[number]["id"];
export const DEFAULT_ICONS: IconStyleId = "tile";

export const FONT_OPTIONS = [
  { id: "square", label: "Квадратний", hint: "Russo One + Rubik" },
  { id: "classic", label: "Класичний", hint: "Georgia + системний" },
] as const;
export type FontId = (typeof FONT_OPTIONS)[number]["id"];
export const DEFAULT_FONT: FontId = "square";

export function normalizeFx(v: string | undefined | null): FxId {
  return (FX_OPTIONS.find((o) => o.id === v)?.id ?? DEFAULT_FX) as FxId;
}
export function normalizeIcons(v: string | undefined | null): IconStyleId {
  return (ICON_STYLES.find((o) => o.id === v)?.id ?? DEFAULT_ICONS) as IconStyleId;
}
export function normalizeFont(v: string | undefined | null): FontId {
  return (FONT_OPTIONS.find((o) => o.id === v)?.id ?? DEFAULT_FONT) as FontId;
}
