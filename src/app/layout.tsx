import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource/yellowtail";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { AppShell } from "@/components/shell/AppShell";

export const metadata: Metadata = {
  title: "Nyx — music, in your pocket",
  description: "Paste a Spotify or YouTube playlist and play it instantly. No login, no keys, all on your device.",
  manifest: "/manifest.webmanifest",
  applicationName: "Nyx",
  appleWebApp: { capable: true, title: "Nyx", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

const bootScript = `try{var s=(JSON.parse(localStorage.getItem('nyx-settings')||'{}').state)||{};var t=s.theme||'light';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.dataset.blur=s.blur||'medium';if(s.reduceMotion==='on')r.dataset.motion='reduce';if((navigator.hardwareConcurrency||8)<=4||(navigator.deviceMemory||8)<=2)r.dataset.lowend='1'}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://www.youtube.com" />
        <link rel="preconnect" href="https://i.ytimg.com" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
