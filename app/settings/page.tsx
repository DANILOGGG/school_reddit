import { cookies } from "next/headers";
import SettingsClient from "@/components/SettingsClient";
import {
  FONT_COOKIE,
  FX_COOKIE,
  ICONS_COOKIE,
  THEME_COOKIE,
  ZOOM_COOKIE,
  normalizeFont,
  normalizeFx,
  normalizeIcons,
  normalizeTheme,
  normalizeZoom,
} from "@/lib/theme";

export const dynamic = "force-dynamic";

const DONATE_URL = process.env.NEXT_PUBLIC_DONATE_URL || "https://send.monobank.ua/";
const TELEGRAM_URL = process.env.NEXT_PUBLIC_TELEGRAM_URL || "https://t.me/";

// Сторінка налаштувань (адреса /settings). Не плутай з app/friends/page.tsx:
// це різні файли з однаковою назвою page.tsx.
export default function SettingsPage() {
  const store = cookies();
  return (
    <SettingsClient
      initialTheme={normalizeTheme(store.get(THEME_COOKIE)?.value)}
      initialZoom={normalizeZoom(store.get(ZOOM_COOKIE)?.value)}
      initialFx={normalizeFx(store.get(FX_COOKIE)?.value)}
      initialIcons={normalizeIcons(store.get(ICONS_COOKIE)?.value)}
      initialFont={normalizeFont(store.get(FONT_COOKIE)?.value)}
      donateUrl={DONATE_URL}
      telegramUrl={TELEGRAM_URL}
    />
  );
}
