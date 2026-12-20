import { cookies } from "next/headers";
import SettingsClient from "@/components/SettingsClient";
import { THEME_COOKIE, ZOOM_COOKIE, normalizeTheme, normalizeZoom } from "@/lib/theme";

export const dynamic = "force-dynamic";

const DONATE_URL = process.env.NEXT_PUBLIC_DONATE_URL || "https://send.monobank.ua/";
const TELEGRAM_URL = process.env.NEXT_PUBLIC_TELEGRAM_URL || "https://t.me/";

export default function SettingsPage() {
  const store = cookies();
  return (
    <SettingsClient
      initialTheme={normalizeTheme(store.get(THEME_COOKIE)?.value)}
      initialZoom={normalizeZoom(store.get(ZOOM_COOKIE)?.value)}
      donateUrl={DONATE_URL}
      telegramUrl={TELEGRAM_URL}
    />
  );
}
