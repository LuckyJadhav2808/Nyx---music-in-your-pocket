"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, Monitor, Moon, RefreshCw, Sun, Upload } from "lucide-react";
import { useSettings, type Settings } from "@/store/settings";
import { useLibrary } from "@/store/library";
import { useUI } from "@/store/ui";
import { usePlayer } from "@/store/player";
import { engine } from "@/player/engine";
import { setThemeAnimated } from "@/lib/theme";
import { cn, isIOS } from "@/lib/util";

const VERSION = "1.0.0";

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <p className="eyebrow mb-2 px-2">{title}</p>
      <div className="card divide-y divide-line overflow-hidden !rounded-[28px]">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 px-5 py-3">
      <div className="min-w-0">
        <p className="text-[15px] font-semibold">{label}</p>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cn("relative h-8 w-14 rounded-full transition-colors", on ? "bg-accent" : "bg-surface2 ring-1 ring-line")}>
      <span className={cn("absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all", on ? "left-7" : "left-1")} />
    </button>
  );
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T, e: React.MouseEvent) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-surface2 p-1">
      {options.map(([k, l]) => (
        <button key={k} role="radio" aria-checked={value === k} onClick={(e) => onChange(k, e)} className={cn("h-9 rounded-full px-3 text-[13px] font-semibold transition-colors", value === k ? "bg-surface text-ink shadow-soft" : "text-muted")}>
          {l}
        </button>
      ))}
    </div>
  );
}

const SHORTCUTS: [string, string][] = [["Space", "Play / pause"], ["← →", "Seek 5s"], ["Shift + ← →", "Previous / next"], ["↑ ↓", "Volume"], ["M", "Mute"], ["L", "Like"], ["N / P", "Next / previous"], ["S / R", "Shuffle / repeat"], ["/", "Search"], ["Ctrl/⌘ K", "Command palette"]];

export default function SettingsPage() {
  const s = useSettings();
  const router = useRouter();
  const [now] = useState(() => Date.now());
  const set = s.set;
  const lib = useLibrary();
  const speed = usePlayer((p) => p.speed);
  const installEvent = useUI((u) => u.installEvent) as (Event & { prompt?: () => Promise<void> }) | null;
  const [usage, setUsage] = useState<{ used: number; quota: number; persisted: boolean } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const ios = typeof navigator !== "undefined" && isIOS();

  useEffect(() => {
    void (async () => {
      try {
        const est = await navigator.storage?.estimate?.();
        const persisted = (await navigator.storage?.persisted?.()) ?? false;
        if (est) setUsage({ used: est.usage ?? 0, quota: est.quota ?? 0, persisted });
      } catch {
        /* ignore */
      }
    })();
  }, [lib.tracks]);

  const mb = (n: number) => (n / 1048576).toFixed(n > 1e8 ? 0 : 1);
  const toggleNotif = async (v: boolean) => {
    if (v && "Notification" in window) {
      const r = await Notification.requestPermission();
      if (r !== "granted") return void toast("Notifications are blocked in your browser settings.");
    }
    set({ notifications: v });
  };
  const exportBackup = async () => {
    const data = await lib.exportBackup();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    a.download = `nyx-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    set({ lastBackup: Date.now() });
    toast.success("Backup saved");
  };
  const importBackup = async (f: File) => {
    try {
      const n = await lib.importBackup(JSON.parse(await f.text()));
      toast.success(n ? `Restored ${n} playlist${n > 1 ? "s" : ""}` : "Nothing new to restore");
    } catch (e) {
      toast.error((e as Error).message || "Couldn't read that file.");
    }
  };
  const checkUpdate = async () => {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (!reg) return void toast("You're on the latest version (v" + VERSION + ")");
    await reg.update();
    toast("Checked — you'll get a prompt if there's a new version.");
  };
  const reset = () =>
    useUI.getState().openSheet({
      title: "Erase everything?",
      subtitle: "Playlists, likes, history and settings on this device will be deleted.",
      actions: [{ label: "Yes, erase all data", danger: true, run: async () => { await lib.resetAll(); useSettings.getState().reset(); toast("Nyx has been reset"); setTimeout(() => router.push("/"), 600); } }],
    });
  const backupAge = s.lastBackup ? Math.round((now - s.lastBackup) / 864e5) : null;
  const patch = <K extends keyof Settings>(k: K) => (v: Settings[K]) => set({ [k]: v } as Partial<Settings>);

  return (
    <div className="space-y-7 pt-2">
      <div>
        <p className="eyebrow">Make it yours</p>
        <h1 className="text-[34px] font-extrabold leading-tight tracking-tight">Settings</h1>
      </div>

      <Section title="Appearance">
        <Row label="Theme">
          <div role="radiogroup" aria-label="Theme" className="flex rounded-full bg-surface2 p-1">
            {([["light", Sun], ["system", Monitor], ["dark", Moon]] as const).map(([k, Icon]) => (
              <button key={k} role="radio" aria-checked={s.theme === k} aria-label={k} onClick={(e) => setThemeAnimated(k, { x: e.clientX, y: e.clientY })} className={cn("grid h-9 w-11 place-items-center rounded-full", s.theme === k ? "bg-surface shadow-soft" : "text-muted")}>
                <Icon size={16} />
              </button>
            ))}
          </div>
        </Row>
        <Row label="Accent colour" hint="Dynamic follows the artwork of the current song">
          <Seg label="Accent" value={s.accentMode} options={[["fixed", "Indigo"], ["dynamic", "Dynamic"]]} onChange={patch("accentMode")} />
        </Row>
        <Row label="Glass blur" hint="Lower saves battery on older phones">
          <Seg label="Blur" value={s.blur} options={[["off", "Off"], ["low", "Low"], ["medium", "Med"], ["high", "High"]]} onChange={patch("blur")} />
        </Row>
        <Row label="Reduce motion">
          <Seg label="Reduce motion" value={s.reduceMotion} options={[["system", "System"], ["on", "On"], ["off", "Off"]]} onChange={patch("reduceMotion")} />
        </Row>
      </Section>

      <Section title="Playback">
        <Row label="Crossfade" hint="Blend the end of a song into the next">
          <Toggle label="Crossfade" on={s.crossfadeOn} onChange={patch("crossfadeOn")} />
        </Row>
        <Row label={`Crossfade length · ${s.crossfadeSec}s`}>
          <input type="range" aria-label="Crossfade seconds" min={0} max={12} step={1} value={s.crossfadeSec} disabled={!s.crossfadeOn} onChange={(e) => set({ crossfadeSec: Number(e.target.value) })} className="nyx-range w-36" style={{ ["--p" as string]: `${(s.crossfadeSec / 12) * 100}%`, ["--b" as string]: `${(s.crossfadeSec / 12) * 100}%` }} />
        </Row>
        <Row label="Fade on skip & pause" hint="Soft 0.2s fades instead of hard cuts">
          <Toggle label="Fade on skip" on={s.fadeOnSkip} onChange={patch("fadeOnSkip")} />
        </Row>
        <Row label="Gapless within albums" hint="Skip crossfade between tracks of the same album">
          <Toggle label="Gapless albums" on={s.gaplessAlbum} onChange={patch("gaplessAlbum")} />
        </Row>
        {ios && <p className="bg-amber-500/10 px-5 py-3 text-xs text-muted">iPhone & iPad ignore volume control for embedded players, so crossfade falls back to a quick gapless handoff.</p>}
        <Row label="Default speed">
          <Seg label="Speed" value={String(s.defaultSpeed)} options={[["0.75", "0.75×"], ["1", "1×"], ["1.25", "1.25×"], ["1.5", "1.5×"]]} onChange={(v) => { set({ defaultSpeed: Number(v) }); if (speed !== Number(v)) engine.setSpeed(Number(v)); }} />
        </Row>
        <Row label="Autoplay similar songs" hint="Keep going when your queue ends">
          <Toggle label="Autoplay similar" on={s.autoplaySimilar} onChange={patch("autoplaySimilar")} />
        </Row>
        <Row label="Quality hint" hint="A request — YouTube decides">
          <Seg label="Quality" value={s.quality} options={[["auto", "Auto"], ["small", "Low"], ["large", "High"]]} onChange={patch("quality")} />
        </Row>
        <Row label="Data saver" hint="Low quality, no next-track preloading">
          <Toggle label="Data saver" on={s.dataSaver} onChange={patch("dataSaver")} />
        </Row>
        <Row label="Haptics">
          <Toggle label="Haptics" on={s.haptics} onChange={patch("haptics")} />
        </Row>
      </Section>

      <Section title="Notifications & region">
        <Row label="Local notifications" hint="Import finished, sleep timer ended. No server push, ever.">
          <Toggle label="Notifications" on={s.notifications} onChange={(v) => void toggleNotif(v)} />
        </Row>
        <Row label="Region" hint="Saved on this device for regional picks (search stays global for now)">
          <select aria-label="Region" value={s.region} onChange={(e) => set({ region: e.target.value })} className="h-10 rounded-full bg-surface2 px-3 text-sm font-semibold outline-none">
            {["US", "GB", "CA", "AU", "DE", "FR", "ES", "IT", "BR", "MX", "IN", "JP", "KR", "NG", "ZA"].map((r) => <option key={r}>{r}</option>)}
          </select>
        </Row>
      </Section>

      <Section title="Storage">
        <Row label="On this device" hint={usage ? `${mb(usage.used)} MB of ${mb(usage.quota)} MB · ${usage.persisted ? "protected from auto-clean" : "may be cleaned if storage is low"}` : "Calculating…"}>
          <button onClick={async () => { const ok = await navigator.storage?.persist?.(); toast(ok ? "Storage is now protected" : "Your browser didn't grant persistence"); }} className="press h-10 rounded-full bg-surface2 px-4 text-sm font-semibold">Protect</button>
        </Row>
        <Row label="Clear cache" hint="Artwork, palettes and auto-matches. Your library stays.">
          <button onClick={async () => { await lib.clearCache(); toast.success("Cache cleared"); }} className="press h-10 rounded-full bg-surface2 px-4 text-sm font-semibold">Clear</button>
        </Row>
      </Section>

      <Section title="Backup" id="backup">
        <Row label="Export library" hint={backupAge === null ? "Never backed up" : `Last backup ${backupAge === 0 ? "today" : `${backupAge} day${backupAge > 1 ? "s" : ""} ago`}`}>
          <button onClick={() => void exportBackup()} className="press flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accentfg"><Download size={15} /> Export</button>
        </Row>
        <Row label="Import backup" hint="Merges with what's here">
          <button onClick={() => file.current?.click()} className="press flex h-10 items-center gap-2 rounded-full bg-surface2 px-4 text-sm font-semibold"><Upload size={15} /> Import</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importBackup(f); e.target.value = ""; }} />
        </Row>
      </Section>

      <Section title="Keyboard shortcuts">
        <div className="grid grid-cols-1 gap-x-8 px-5 py-3 sm:grid-cols-2">
          {SHORTCUTS.map(([k, d]) => (
            <div key={k} className="flex items-center justify-between py-1.5 text-sm">
              <span className="text-muted">{d}</span>
              <kbd className="rounded-md bg-surface2 px-2 py-0.5 text-xs font-semibold">{k}</kbd>
            </div>
          ))}
        </div>
      </Section>

      <Section title="App">
        <Row label="Install Nyx" hint="Add to your home screen for a full-screen app">
          <button onClick={() => (installEvent?.prompt ? void installEvent.prompt() : ios ? useUI.getState().set({ iosInstallOpen: true }) : toast("Use your browser menu → “Install app”."))} className="press h-10 rounded-full bg-surface2 px-4 text-sm font-semibold">Install</button>
        </Row>
        <Row label="Welcome tour">
          <button onClick={() => set({ onboarded: false })} className="press h-10 rounded-full bg-surface2 px-4 text-sm font-semibold">Replay</button>
        </Row>
        <Row label={`Version ${VERSION}`} hint="Offline-first PWA">
          <button onClick={() => void checkUpdate()} className="press flex h-10 items-center gap-2 rounded-full bg-surface2 px-4 text-sm font-semibold"><RefreshCw size={14} /> Check</button>
        </Row>
        <Row label="Reset Nyx" hint="Erase all data on this device">
          <button onClick={reset} className="press h-10 rounded-full bg-red-500/10 px-4 text-sm font-semibold text-red-600 dark:text-red-400">Reset</button>
        </Row>
      </Section>
    </div>
  );
}
