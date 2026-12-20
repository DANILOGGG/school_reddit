import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import TopNav from "@/components/TopNav";
import BottomNav from "@/components/BottomNav";
import VisitTracker from "@/components/VisitTracker";
import ViewTracker from "@/components/ViewTracker";
import HideOnBanned from "@/components/HideOnBanned";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import {
  THEME_COOKIE,
  THEME_MAP,
  ZOOM_COOKIE,
  normalizeTheme,
  normalizeZoom,
  themeCss,
} from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Шкільна дошка",
  description: "Місце для історій, фото та думок нашої школи",
  applicationName: "Шкільна дошка",
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: "Шкільна дошка",
    statusBarStyle: "black-translucent",
  },
};

// Колір рядка стану телефона підлаштовується під обрану тему.
// viewportFit: "cover" потрібен, щоб нижнє меню враховувало «підборіддя» iPhone.
export function generateViewport(): Viewport {
  const theme = normalizeTheme(cookies().get(THEME_COOKIE)?.value);
  return {
    themeColor: THEME_MAP[theme].tokens.base,
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Тема й масштаб зберігаються в cookie, тож сервер одразу віддає сторінку
  // з потрібними кольорами (без «спалаху» іншої теми при завантаженні).
  const cookieStore = cookies();
  const theme = normalizeTheme(cookieStore.get(THEME_COOKIE)?.value);
  const zoom = normalizeZoom(cookieStore.get(ZOOM_COOKIE)?.value);

  return (
    <html
      lang="uk"
      data-theme={theme}
      style={{ fontSize: `${zoom}%` }}
      suppressHydrationWarning
    >
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss() }} />
      </head>
      <body className="min-h-screen bg-base font-body text-paper">
        <VisitTracker />
        <ViewTracker />
        <ServiceWorkerRegister />
        <HideOnBanned>
          <Suspense
            fallback={<div className="h-[57px] border-b border-border bg-base" />}
          >
            <TopNav />
          </Suspense>
        </HideOnBanned>
        <main className="mx-auto max-w-2xl px-3 pb-32 pt-5 sm:px-4">
          {children}
        </main>
        <HideOnBanned>
          <Suspense fallback={null}>
            <BottomNav />
          </Suspense>
        </HideOnBanned>
      </body>
    </html>
  );
}
