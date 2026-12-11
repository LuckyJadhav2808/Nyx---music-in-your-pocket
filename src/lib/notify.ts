import { currentSettings } from "@/store/settings";

/** Optional local notifications (no server push). Behind a Settings toggle. */
export async function notify(title: string, body: string) {
  try {
    if (typeof window === "undefined" || !currentSettings().notifications) return;
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg) await reg.showNotification(title, { body, icon: "/icons/icon-192.png", tag: "nyx" });
    else new Notification(title, { body, icon: "/icons/icon-192.png" });
  } catch {
    /* ignore */
  }
}
