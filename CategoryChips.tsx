import Link from "next/link";

// Категорії стрічки: замість випадного вікна — рядок кнопок угорі головної.
const CHIPS = [
  { key: undefined, href: "/", label: "Усі пости" },
  { key: "anonymous", href: "/?category=anonymous", label: "Анонімні" },
  { key: "news", href: "/?category=news", label: "Новини" },
  { key: "thoughts", href: "/?category=thoughts", label: "Думки" },
] as const;

export default function CategoryChips({ active }: { active: string | undefined }) {
  return (
    <nav
      aria-label="Категорії"
      className="-mx-3 mb-4 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0"
    >
      {CHIPS.map((c) => {
        const isActive = (active ?? undefined) === c.key;
        return (
          <Link
            key={c.label}
            href={c.href}
            aria-current={isActive ? "page" : undefined}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${
              isActive
                ? "border-chalk bg-chalk text-base"
                : "border-border bg-surface text-paper hover:border-chalk"
            }`}
          >
            {c.label}
          </Link>
        );
      })}
    </nav>
  );
}
