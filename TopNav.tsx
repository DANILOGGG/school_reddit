import Link from "next/link";
import { getIsAdmin, getUser } from "@/lib/supabase/server";

// Верхня смужка тільки з назвою сайту. Усі кнопки перенесено в нижнє меню
// (BottomNav), а розділи «Про сайт», донат, Telegram, статистика й тема — у налаштування.
export default async function TopNav() {
  const user = await getUser();
  // Перевірка адміна кешується на весь запит, тож це не додатковий запит до бази
  const isAdmin = user ? await getIsAdmin(user.id) : false;

  return (
    <header
      className="sticky top-0 z-10 border-b border-border bg-base/95 backdrop-blur"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="mx-auto flex max-w-2xl items-center justify-center px-3 py-3 sm:justify-start">
        <Link href="/" className="font-display text-xl text-paper">
          Шкільна дошка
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
