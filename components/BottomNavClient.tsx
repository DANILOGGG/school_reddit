"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Props = {
  nickname: string;
  avatarUrl: string | null;
  unreadMessages: number;
  pendingRequests: number;
};

// ---------- великі значки ----------
// Активна вкладка малюється суцільною (як в Instagram), неактивна — контуром.

type IconProps = { active: boolean };

function HomeIcon({ active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill={active ? "currentColor" : "none"}>
      <path
        d="M3.5 10.6 12 3.5l8.5 7.1V19a1.5 1.5 0 0 1-1.5 1.5h-4.2v-5.8H9.2v5.8H5A1.5 1.5 0 0 1 3.5 19z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FriendsIcon({ active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none">
      <circle
        cx="9"
        cy="8"
        r="3.6"
        stroke="currentColor"
        strokeWidth="1.9"
        fill={active ? "currentColor" : "none"}
      />
      <path
        d="M2.6 20c0-3.5 2.9-5.9 6.4-5.9s6.4 2.4 6.4 5.9"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        fill={active ? "currentColor" : "none"}
      />
      <circle
        cx="17.2"
        cy="9"
        r="2.7"
        stroke="currentColor"
        strokeWidth="1.9"
        fill={active ? "currentColor" : "none"}
      />
      <path
        d="M17.6 14.3c2.6.3 4.1 2.2 4.1 4.9"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

function BellIcon({ active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill={active ? "currentColor" : "none"}>
      <path
        d="M18 8.5a6 6 0 1 0-12 0c0 6.5-2.7 8.5-2.7 8.5h17.4S18 15 18 8.5z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M13.8 20.5a2 2 0 0 1-3.6 0"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none">
      <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-flag px-1 text-[10px] font-semibold leading-none text-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}

export default function BottomNavClient({
  nickname,
  avatarUrl,
  unreadMessages,
  pendingRequests,
}: Props) {
  const pathname = usePathname();

  // У відкритому чаті (/friends/<id>) нижнє меню ховаємо, як у Telegram:
  // там своє поле вводу. На екранах входу й бану меню теж не потрібне.
  if (
    /^\/friends\/[^/]+/.test(pathname) ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/banned")
  ) {
    return null;
  }

  const isHome = pathname === "/";
  const isFriends = pathname.startsWith("/friends");
  const isActivity = pathname.startsWith("/activity");
  const isProfile = pathname.startsWith("/profile") || pathname.startsWith("/settings");
  const isNew = pathname.startsWith("/new");

  const tab = "relative flex flex-1 flex-col items-center justify-end gap-0.5 pb-1 pt-2 transition-colors";
  const on = "text-chalk";
  const off = "text-muted hover:text-paper";

  return (
    <nav
      aria-label="Головне меню"
      className="fixed inset-x-0 bottom-0 z-[15] border-t border-border bg-base/95 backdrop-blur"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="mx-auto flex max-w-2xl items-end px-2">
        <Link href="/" className={`${tab} ${isHome ? on : off}`} aria-current={isHome ? "page" : undefined}>
          <HomeIcon active={isHome} />
          <span className="text-[11px] font-medium">Головна</span>
        </Link>

        <Link
          href="/friends"
          className={`${tab} ${isFriends ? on : off}`}
          aria-current={isFriends ? "page" : undefined}
        >
          <span className="relative">
            <FriendsIcon active={isFriends} />
            <Badge count={unreadMessages} />
          </span>
          <span className="text-[11px] font-medium">Друзі</span>
        </Link>

        {/* Велика кнопка «створити пост» посередині, трохи вище за решту */}
        <Link
          href="/new"
          aria-label="Новий пост"
          aria-current={isNew ? "page" : undefined}
          className="flex flex-1 items-start justify-center"
        >
          <span
            className={`-mt-5 flex h-14 w-14 items-center justify-center rounded-2xl text-base shadow-lg ring-4 ring-base transition active:scale-95 ${
              isNew ? "bg-mint" : "bg-chalk"
            }`}
          >
            <PlusIcon />
          </span>
        </Link>

        <Link
          href="/activity"
          className={`${tab} ${isActivity ? on : off}`}
          aria-current={isActivity ? "page" : undefined}
        >
          <span className="relative">
            <BellIcon active={isActivity} />
            <Badge count={pendingRequests} />
            {pendingRequests === 0 && unreadMessages > 0 && (
              <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-flag ring-2 ring-base" />
            )}
          </span>
          <span className="text-[11px] font-medium">Події</span>
        </Link>

        <Link
          href="/profile"
          className={`${tab} ${isProfile ? on : off}`}
          aria-current={isProfile ? "page" : undefined}
        >
          <span
            className={`flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-surfaceRaised ${
              isProfile ? "ring-2 ring-chalk ring-offset-2 ring-offset-base" : "ring-1 ring-border"
            }`}
          >
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" decoding="async" className="h-full w-full object-cover" />
            ) : (
              <span className="text-xs font-semibold text-mint">
                {nickname[0]?.toUpperCase() ?? "?"}
              </span>
            )}
          </span>
          <span className="text-[11px] font-medium">Профіль</span>
        </Link>
      </div>
    </nav>
  );
}
