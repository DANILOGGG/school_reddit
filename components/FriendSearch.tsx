"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Found = { id: string; nickname: string; avatar_url: string | null };

// Пошук людей за ніком: відкриває їхній профіль, де є кнопка «Додати в друзі».
export default function FriendSearch({ myId }: { myId: string }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Found[]>([]);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      setSearched(false);
      return;
    }
    let alive = true;
    setBusy(true);
    const timer = setTimeout(async () => {
      // символи % і _ у ніку — звичайні символи, а не шаблон пошуку
      const safe = term.replace(/[\\%_]/g, (m) => "\\" + m);
      const { data } = await createClient()
        .from("profiles")
        .select("id, nickname, avatar_url")
        .ilike("nickname", `%${safe}%`)
        .neq("id", myId)
        .order("nickname")
        .limit(20);
      if (!alive) return;
      setResults((data as Found[]) ?? []);
      setSearched(true);
      setBusy(false);
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q, myId]);

  return (
    <div>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Почни вводити нік…"
        autoComplete="off"
        className="w-full rounded-full border border-border bg-surface px-5 py-3 text-paper outline-none placeholder:text-muted focus:border-chalk"
      />

      <div className="mt-3 flex flex-col gap-2">
        {q.trim().length < 2 && (
          <p className="px-1 text-sm text-muted">Введи щонайменше 2 символи.</p>
        )}
        {busy && <p className="px-1 text-sm text-muted">Шукаю…</p>}
        {!busy && searched && results.length === 0 && (
          <p className="px-1 text-sm text-muted">Нікого не знайдено.</p>
        )}
        {results.map((p) => (
          <Link
            key={p.id}
            href={`/u/${p.nickname}`}
            className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 transition hover:border-chalk/60"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-chalk bg-surfaceRaised">
              {p.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="font-semibold text-mint">{p.nickname[0]?.toUpperCase()}</span>
              )}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium text-paper">{p.nickname}</span>
            <span className="text-sm text-mint">Профіль →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
