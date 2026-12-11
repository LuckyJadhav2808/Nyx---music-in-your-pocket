"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Bell, ChevronLeft, Gem, Home, Info, Library, Moon, Plus, Search, Settings, Sun, WifiOff } from "lucide-react";
import { useUI } from "@/store/ui";
import { useSettings } from "@/store/settings";
import { useLibrary } from "@/store/library";
import { useMounted } from "@/lib/hooks";
import { resolveDark, setThemeAnimated } from "@/lib/theme";
import { cn } from "@/lib/util";

const ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/library", label: "Library", icon: Library },
  { href: "/import", label: "Import", icon: Plus, center: true },
  { href: "/discover", label: "Discover", icon: Gem },
  { href: "/search", label: "Search", icon: Search },
] as const;

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function PillNav() {
  const path = usePathname();
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-28 lg:hidden"
        style={{
          background: "linear-gradient(to top, var(--bg) 22%, transparent)",
          WebkitMaskImage: "linear-gradient(to top, #000 50%, transparent)",
          maskImage: "linear-gradient(to top, #000 50%, transparent)",
        }}
      />
      <nav
        aria-label="Primary"
        className="glass fixed bottom-[calc(env(safe-area-inset-bottom)+14px)] left-1/2 z-50 flex h-[58px] w-[calc(100%-28px)] max-w-[360px] -translate-x-1/2 items-center justify-around rounded-full px-2 shadow-big ring-1 ring-line lg:hidden"
      >
        {ITEMS.map(({ href, icon: Icon, label, ...rest }) => {
          const active = isActive(path, href);
          const center = "center" in rest;
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              prefetch
              className="press relative grid h-11 w-11 place-items-center rounded-full"
            >
              {active && !center && (
                <motion.span
                  layoutId="pill-active"
                  className="absolute inset-0 rounded-full bg-accent/12"
                  transition={{ type: "spring", stiffness: 500, damping: 34 }}
                />
              )}
              {center ? (
                <span className={cn("relative grid h-10 w-10 place-items-center rounded-full bg-surface text-ink shadow-soft ring-1 ring-line", active && "bg-accent text-accentfg ring-accent")}>
                  <Icon size={20} strokeWidth={2.4} />
                </span>
              ) : (
                <Icon size={20} className={cn("relative transition-colors", active ? "text-accent" : "text-muted")} strokeWidth={active ? 2.4 : 1.9} />
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const mounted = useMounted();
  const theme = useSettings((s) => s.theme);
  const dark = mounted && resolveDark(theme);
  const toggle = (e: React.MouseEvent) => setThemeAnimated(dark ? "light" : "dark", { x: e.clientX, y: e.clientY });

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
        title={dark ? "Light theme" : "Dark theme"}
        className="press grid h-9 w-9 place-items-center rounded-full bg-surface2 text-ink ring-1 ring-line"
      >
        {dark ? <Sun size={16} /> : <Moon size={16} />}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      className="press flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold text-muted hover:bg-surface2 hover:text-ink"
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />} {dark ? "Light theme" : "Dark theme"}
    </button>
  );
}

export function TopBar() {
  const path = usePathname();
  const router = useRouter();
  const online = useUI((s) => s.online);
  const openSheet = useUI((s) => s.openSheet);
  const lastBackup = useSettings((s) => s.lastBackup);
  const hasData = useLibrary((s) => s.playlists.length > 0);
  const [now] = useState(() => Date.now());
  const detail = path.startsWith("/playlist/") || path === "/import" || path === "/about";
  const backupDue = hasData && now - lastBackup > 14 * 864e5;

  const bell = () =>
    openSheet({
      title: "Notifications",
      subtitle: "Nothing noisy — just what matters",
      actions: [
        ...(!online ? [{ label: "You're offline — your library works, playback needs internet", run: () => {} }] : []),
        ...(backupDue ? [{ label: "It's been a while — back up your library", run: () => router.push("/settings#backup") }] : []),
        { label: "Settings & preferences", run: () => router.push("/settings") },
        { label: "Help & about", run: () => router.push("/about") },
      ],
    });

  return (
    <header className={cn("safe-top sticky top-0 z-30 bg-bg/85 backdrop-blur-md lg:static lg:bg-transparent lg:backdrop-blur-none", path === "/library" && "hidden lg:block")}>
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-5 lg:h-16 lg:px-8">
        {detail ? (
          <button aria-label="Back" onClick={() => (history.length > 1 ? router.back() : router.push("/"))} className="press grid h-9 w-9 place-items-center rounded-full bg-surface2 text-ink">
            <ChevronLeft size={20} />
          </button>
        ) : (
          <Link href="/settings" aria-label="Profile and settings" className="press relative grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#1f2448] to-[#3b4587] text-xs font-bold text-white shadow-soft">
            N
            {backupDue && <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full border-2 border-bg bg-rose-500" />}
          </Link>
        )}
        <Link href="/" aria-label="Nyx home" className="script text-[28px] leading-none text-accent lg:hidden">
          Nyx
        </Link>
        <div className="flex items-center gap-2">
          {!online && (
            <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
              <WifiOff size={12} /> Offline
            </span>
          )}
          <ThemeToggle compact />
          <button aria-label="Notifications" onClick={bell} className="press relative grid h-9 w-9 place-items-center rounded-full bg-surface2 text-ink ring-1 ring-line">
            <Bell size={17} />
          </button>
        </div>
      </div>
    </header>
  );
}

export function Sidebar() {
  const path = usePathname();
  const playlists = useLibrary((s) => s.playlists);
  const pinned = useMemo(() => playlists.filter((p) => p.pinned).slice(0, 6), [playlists]);
  const all = [...ITEMS.filter((i) => i.href !== "/import"), { href: "/import", label: "Import", icon: Plus }];
  return (
    <aside className="glass fixed inset-y-3 left-3 z-40 hidden w-[240px] flex-col rounded-[30px] p-4 shadow-soft ring-1 ring-line lg:flex">
      <Link href="/" className="script px-3 pb-4 pt-2 text-5xl leading-none">
        Nyx
      </Link>
      <nav className="flex flex-col gap-1" aria-label="Primary">
        {all.map(({ href, label, icon: Icon }) => {
          const active = isActive(path, href);
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn("press flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold", active ? "bg-accent text-accentfg" : "text-muted hover:bg-surface2 hover:text-ink")}>
              <Icon size={19} /> {label}
            </Link>
          );
        })}
      </nav>
      {pinned.length > 0 && (
        <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
          <p className="eyebrow px-3 pb-2">Pinned</p>
          {pinned.map((p) => (
            <Link key={p.id} href={`/playlist/${p.id}`} className="block truncate rounded-xl px-3 py-2 text-sm font-medium text-muted hover:bg-surface2 hover:text-ink">
              {p.name}
            </Link>
          ))}
        </div>
      )}
      <div className="mt-auto flex flex-col gap-1 pt-4">
        <ThemeToggle />
        <Link href="/settings" className={cn("press flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold", path === "/settings" ? "bg-accent text-accentfg" : "text-muted hover:bg-surface2")}>
          <Settings size={19} /> Settings
        </Link>
        <Link href="/about" className="press flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold text-muted hover:bg-surface2">
          <Info size={19} /> Help & about
        </Link>
        <p className="px-3 pt-2 text-[11px] text-muted">
          Press <kbd className="rounded bg-surface2 px-1">Ctrl</kbd> <kbd className="rounded bg-surface2 px-1">K</kbd> for commands
        </p>
      </div>
    </aside>
  );
}
