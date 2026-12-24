/** @type {import('tailwindcss').Config} */

// Кольори беруться зі змінних, які задає тема (див. lib/theme.ts).
// Формат rgb(var(--c-x) / <alpha-value>) зберігає прозорості на кшталт bg-base/70.
const c = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Фони
        base: c("base"),
        surface: c("surface"),
        surfaceRaised: c("surfaceRaised"),
        border: c("border"),
        // Відтінки акценту — від глибокого до яскравого
        moss: c("moss"),
        forest: c("forest"),
        chalk: c("chalk"),
        mint: c("mint"),
        neon: c("neon"),
        // Текст
        paper: c("paper"),
        muted: c("muted"),
        // Службові
        flag: c("flag"),
        gold: c("gold"),
      },
      fontFamily: {
        // Самі шрифти й запасний варіант задає globals.css (змінні --font-*),
        // щоб у налаштуваннях можна було перемикати «квадратний» і «класичний».
        display: ["var(--font-display)"],
        body: ["var(--font-body)"],
      },
    },
  },
  plugins: [],
};
