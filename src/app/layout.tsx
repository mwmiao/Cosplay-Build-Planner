import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Public_Sans } from "next/font/google";
import { KeepFormValues } from "@/components/KeepFormValues";
import { I18nProvider } from "@/i18n/client";
import { getI18n } from "@/i18n/server";
import { DEFAULT_PALETTE, THEME_COLORS } from "@/lib/palettes";
import "./globals.css";

const display = Barlow_Condensed({ subsets: ["latin", "latin-ext"], weight: ["600", "700"], variable: "--font-display", display: "swap" });
const body = Public_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: { default: t.app.name, template: `%s · ${t.app.shortName}` },
    description: t.app.description,
    manifest: "/manifest.webmanifest",
    icons: { icon: "/icon.svg", apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "Cosplay", statusBarStyle: "default" },
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS[DEFAULT_PALETTE][0] },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS[DEFAULT_PALETTE][1] },
  ],
};

// Applies the saved light/dark choice (or the system preference) and colour theme before first paint.
const themeScript = `(function(){try{var t=localStorage.getItem('theme');var d=t==='dark'||((!t||t==='system')&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);var c=${JSON.stringify(THEME_COLORS)};var p=localStorage.getItem('palette');if(Object.prototype.hasOwnProperty.call(c,p)){document.documentElement.dataset.palette=p;document.addEventListener('DOMContentLoaded',function(){document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute('content',c[p][(m.getAttribute('media')||'').indexOf('dark')>-1?1:0]);});});}}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await getI18n();
  return (
    <html lang={locale} suppressHydrationWarning className={`${display.variable} ${body.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">
        <KeepFormValues />
        <I18nProvider locale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}
