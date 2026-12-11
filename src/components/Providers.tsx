"use client";
import { useEffect, useState, type ReactNode } from "react";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { Toaster } from "sonner";
import { kvGet, kvSet } from "@/lib/idb";
import { setHaptics } from "@/lib/util";
import { useSettings } from "@/store/settings";
import { useLibrary } from "@/store/library";
import { engine } from "@/player/engine";
import { EnvBridge, MediaBridge, SWRegister, ShortcutsBridge, ThemeBridge } from "./Bridges";

const persister = {
  persistClient: async (c: unknown) => kvSet("rq-cache", c),
  restoreClient: async () => kvGet<never>("rq-cache"),
  removeClient: async () => kvSet("rq-cache", undefined),
};

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 10 * 60_000, gcTime: 24 * 3600_000, retry: 1, refetchOnWindowFocus: false } } }),
  );

  useEffect(() => {
    void useSettings.persist.rehydrate();
    setHaptics(useSettings.getState().haptics);
    const unsub = useSettings.subscribe((s) => setHaptics(s.haptics));
    void unsub;
    (async () => {
      await useLibrary.getState().init();
      engine.init();
      engine.applyDefaultSpeed();
      await engine.restoreSession();
    })();
  }, []);

  return (
    <PersistQueryClientProvider client={qc} persistOptions={{ persister, maxAge: 24 * 3600_000, buster: "v1" }}>
      <ThemeBridge />
      <EnvBridge />
      <MediaBridge />
      <ShortcutsBridge />
      <SWRegister />
      {children}
      <Toaster position="top-center" offset={14} toastOptions={{ style: { borderRadius: 18, fontFamily: "var(--font-sans)" } }} />
    </PersistQueryClientProvider>
  );
}
