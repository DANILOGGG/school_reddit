"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  BellGlyph,
  ChatGlyph,
  GearGlyph,
  GroupsGlyph,
  HomeGlyph,
  PlusGlyph,
} from "@/components/NavIcons";

type Props = {
  nickname: string;
  avatarUrl: string | null;
  unreadMessages: number;
  pendingRequests: number;
};

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-flag px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-surface">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function Item({
  href,
  label,
  active,
  children,
}: {
  href: string;
  label: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      aria-current={active ? "page" : undefined}
      data-active={active}
      className="ni-item"
    >
      {children}
    </Link>
  );
}

export default function BottomNavClient({
  nickname,
  avatarUrl,
  unreadMessages,
  pendingRequests,
}: Props) {
  const pathname = usePathname();

  // У відкритому чаті (/friends/<id>) меню ховаємо, як у Telegram: там своє поле вводу.
  // На екранах входу й бану меню теж не потрібне.
  if (
    /^\/friends\/[^/]+/.test(pathname) ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/banned")
  ) {
    return null;
  }

  const is = {
    home: pathname === "/",
    groups: pathname.startsWith("/groups") || pathname.startsWith("/g/"),
    friends: pathname.startsWith("/friends"),
    activity: pathname.startsWith("/activity"),
    profile: pathname.startsWith("/profile"),
    settings: pathname.startsWith("/settings"),
    create: pathname.startsWith("/new"),
  };

  return (
    <nav
      aria-label="Головне меню"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[15] px-3"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 10px)" }}
    >
      <div className="ni-live dock pointer-events-auto mx-auto grid max-w-md grid-cols-7 items-center rounded-[28px] border border-border bg-surface/80 px-1 py-2 backdrop-blur-xl">
        <Item href="/" label="Головна" active={is.home}>
          <span className="ni-box">
            <HomeGlyph />
          </span>
        </Item>

        <Item href="/groups" label="Групи" active={is.groups}>
          <span className="ni-box">
            <GroupsGlyph />
          </span>
        </Item>

        <Item href="/friends" label="Друзі" active={is.friends}>
          <span className="ni-box">
            <ChatGlyph />
            <Badge count={unreadMessages} />
          </span>
        </Item>

        {/* Велика кнопка «створити пост» посередині, трохи вище за решту */}
        <Link
          href="/new"
          aria-label="Новий пост"
          title="Новий пост"
          aria-current={is.create ? "page" : undefined}
          className="flex justify-center"
        >
          <span className="nav-plus">
            <PlusGlyph />
          </span>
        </Link>

        <Item href="/activity" label="Події" active={is.activity}>
          <span className="ni-box">
            <BellGlyph />
            <Badge count={pendingRequests} />
            {pendingRequests === 0 && unreadMessages > 0 && (
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-flag ring-2 ring-surface" />
            )}
          </span>
        </Item>

        <Item href="/profile" label="Профіль" active={is.profile}>
          <span className="ni-box">
            <span className="ni-avatar">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="" decoding="async" className="h-full w-full object-cover" />
              ) : (
                <span className="text-xs font-semibold">{nickname[0]?.toUpperCase() ?? "?"}</span>
              )}
            </span>
          </span>
        </Item>

        <Item href="/settings" label="Налаштування" active={is.settings}>
          <span className="ni-box">
            <GearGlyph />
          </span>
        </Item>
      </div>
    </nav>
  );
}
