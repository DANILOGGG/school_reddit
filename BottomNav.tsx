import { createClient, getUser } from "@/lib/supabase/server";
import BottomNavClient from "@/components/BottomNavClient";

// Нижнє меню (як у Telegram / Instagram). Тут лише дані: аватарка й лічильники.
// Сама панель з підсвіткою активної вкладки — у BottomNavClient.
export default async function BottomNav() {
  const user = await getUser();
  if (!user) return null;

  const supabase = createClient();
  const [{ data: profile }, { count: pendingCount }, { count: unreadCount }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("nickname, avatar_url")
        .eq("id", user.id)
        .single(),
      supabase
        .from("friendships")
        .select("id", { count: "exact", head: true })
        .eq("addressee_id", user.id)
        .eq("status", "pending"),
      supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("receiver_id", user.id)
        .is("read_at", null),
    ]);

  return (
    <BottomNavClient
      nickname={(profile?.nickname as string | undefined) ?? ""}
      avatarUrl={(profile?.avatar_url as string | null | undefined) ?? null}
      unreadMessages={unreadCount ?? 0}
      pendingRequests={pendingCount ?? 0}
    />
  );
}
