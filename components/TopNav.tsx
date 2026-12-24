import Link from "next/link";
import { getIsAdmin, getUser } from "@/lib/supabase/server";

// Верхня смужка тільки з назвою сайту. Усі кнопки в нижньому меню (BottomNav),
// а розділи «Про сайт», донат, Telegram, статистика, теми й масштаб — у налаштуваннях.
export default async function TopNav() {
  const user = await getUser();
  // Перевірка адміна кешується на весь запит, тож це не додатковий запит до бази
  const isAdmin = user ? await getIsAdmin(user.id) : false;

  return (
    <header
      className="sticky top-0 z-10 border-b border-border bg-base/75 backdrop-blur-xl"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="mx-auto flex max-w-2xl items-center gap-3 px-3 py-2.5">
        <Link href="/" className="flex items-center gap-3" aria-label="Шкільна дошка, на головну">
          <span className="brand-mark" aria-hidden="true">
            Ш
          </span>
          <span className="font-display text-lg tracking-wide text-paper">Шкільна дошка</span>
        </Link>
      </div>

      {isAdmin && (
        <div className="bg-gold/10 px-3 py-1 text-center text-xs text-gold">
          Ти зайшов як адмін
        </div>
      )}
    </header>
  );
}
