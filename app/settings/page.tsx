import { createClient, getUser } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import AcceptFriendButton from "@/components/AcceptFriendButton";
import FriendSearch from "@/components/FriendSearch";
import { formatDateShort, formatTime } from "@/lib/format";
import type { Profile } from "@/lib/types";

export const revalidate = 0;
export const dynamic = "force-dynamic";

type Tab = "chats" | "requests" | "search";

type LastMsg = {
  sender_id: string;
  receiver_id: string;
  body: string | null;
  shared_post_id: string | null;
  created_at: string;
  read_at: string | null;
};

function Avatar({ p, size = "h-12 w-12" }: { p: Pick<Profile, "nickname" | "avatar_url">; size?: string }) {
  return (
    <span
      className={`flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-full border border-chalk bg-surfaceRaised`}
    >
      {p.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.avatar_url} alt="" decoding="async" className="h-full w-full object-cover" />
      ) : (
        <span className="font-semibold text-mint">{p.nickname[0]?.toUpperCase()}</span>
      )}
    </span>
  );
}

// Сьогодні — година, раніше — дата
function shortWhen(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  return sameDay ? formatTime(iso) : formatDateShort(iso);
}

export default async function FriendsPage({
  searchParams,
}: {
  searchParams: { tab?: string };
}) {
  const supabase = createClient();
  const user = await getUser();
  if (!user) redirect("/login");

  const tab: Tab =
    searchParams.tab === "requests" || searchParams.tab === "search" ? searchParams.tab : "chats";

  // Друзі, вхідні заявки й останні повідомлення — одночасно
  const [{ data: friendships }, { data: requests }, { data: recent }] = await Promise.all([
    supabase
      .from("friendships")
      .select(
        "*, requester:profiles!friendships_requester_id_fkey(*), addressee:profiles!friendships_addressee_id_fkey(*)"
      )
      .eq("status", "accepted")
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`),
    supabase
      .from("friendships")
      .select("id, requester:profiles!friendships_requester_id_fkey(id, nickname, avatar_url)")
      .eq("addressee_id", user.id)
      .eq("status", "pending"),
    supabase
      .from("messages")
      .select("sender_id, receiver_id, body, shared_post_id, created_at, read_at")
      .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
      .order("created_at", { ascending: false })
      .limit(300),
  ]);

  const friends: Profile[] = (friendships ?? []).map((f: any) =>
    f.requester_id === user.id ? f.addressee : f.requester
  );

  // Остання переписка й кількість непрочитаних — по кожному другу
  const lastByFriend = new Map<string, LastMsg>();
  const unreadByFriend = new Map<string, number>();
  let totalUnread = 0;
  for (const m of (recent ?? []) as LastMsg[]) {
    const other = m.sender_id === user.id ? m.receiver_id : m.sender_id;
    if (!lastByFriend.has(other)) lastByFriend.set(other, m);
    if (m.receiver_id === user.id && !m.read_at) {
      unreadByFriend.set(other, (unreadByFriend.get(other) ?? 0) + 1);
      totalUnread += 1;
    }
  }

  const sorted = [...friends].sort((a, b) => {
    const la = lastByFriend.get(a.id)?.created_at;
    const lb = lastByFriend.get(b.id)?.created_at;
    if (la && lb) return lb.localeCompare(la);
    if (la) return -1;
    if (lb) return 1;
    return a.nickname.localeCompare(b.nickname, "uk");
  });

  const requestList = (requests ?? []) as any[];

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "chats", label: "Чати", count: totalUnread },
    { key: "requests", label: "Заявки", count: requestList.length },
    { key: "search", label: "Пошук", count: 0 },
  ];

  return (
    <div>
      <div className="mb-4 flex items-end justify-between">
        <h1 className="font-display text-3xl text-paper">Друзі</h1>
        <span className="pb-1 text-sm text-muted">
          {friends.length === 0 ? "ще нікого" : `${friends.length} у списку`}
        </span>
      </div>

      {/* Вкладки всередині розділу */}
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface p-1">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.key === "chats" ? "/friends" : `/friends?tab=${t.key}`}
            replace
            aria-current={tab === t.key ? "page" : undefined}
            className={`relative flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition ${
              tab === t.key ? "bg-chalk text-base" : "text-muted hover:text-paper"
            }`}
          >
            {t.label}
            {t.count > 0 && (
              <span
                className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold ${
                  tab === t.key ? "bg-base text-chalk" : "bg-flag text-white"
                }`}
              >
                {t.count}
              </span>
            )}
          </Link>
        ))}
      </div>

      {tab === "chats" && (
        <>
          {sorted.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center">
              <p className="text-paper">Тут з'являться твої друзі й чати</p>
              <p className="mt-1 text-sm text-muted">
                Знайди людей на вкладці «Пошук» і додай їх у друзі.
              </p>
              <Link
                href="/friends?tab=search"
                replace
                className="mt-4 inline-block rounded-full bg-chalk px-5 py-2 text-sm font-medium text-base"
              >
                Знайти друзів
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {sorted.map((friend) => {
                const last = lastByFriend.get(friend.id);
                const unread = unreadByFriend.get(friend.id) ?? 0;
                const preview = last
                  ? (last.sender_id === user.id ? "Ти: " : "") +
                    (last.body?.trim() || (last.shared_post_id ? "Поділився(-лась) постом" : "Повідомлення"))
                  : "Напиши першим";
                return (
                  <Link
                    key={friend.id}
                    href={`/friends/${friend.id}`}
                    className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 transition hover:border-chalk/60"
                  >
                    <Avatar p={friend} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-medium text-paper">{friend.nickname}</span>
                        {last && (
                          <span className={`shrink-0 text-xs ${unread ? "text-mint" : "text-muted"}`}>
                            {shortWhen(last.created_at)}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span
                          className={`truncate text-sm ${unread ? "font-medium text-paper" : "text-muted"}`}
                        >
                          {preview}
                        </span>
                        {unread > 0 && (
                          <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-chalk px-1.5 text-[11px] font-semibold text-base">
                            {unread}
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === "requests" && (
        <>
          {requestList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center text-muted">
              Нових заявок у друзі немає.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {requestList.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3"
                >
                  <Avatar p={r.requester} />
                  <Link
                    href={`/u/${r.requester.nickname}`}
                    className="min-w-0 flex-1 truncate font-medium text-paper hover:underline"
                  >
                    {r.requester.nickname}
                  </Link>
                  <AcceptFriendButton friendshipId={r.id} />
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "search" && <FriendSearch myId={user.id} />}
    </div>
  );
}
