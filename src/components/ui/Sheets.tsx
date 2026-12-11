"use client";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useUI } from "@/store/ui";
import { cn } from "@/lib/util";

export function ActionSheet() {
  const sheet = useUI((s) => s.sheet);
  const close = useUI((s) => s.closeSheet);
  useEffect(() => {
    if (!sheet) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [sheet, close]);
  return (
    <AnimatePresence>
      {sheet && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label="Close" className="absolute inset-0 bg-black/40" onClick={close} />
          <motion.div
            role="dialog"
            aria-label={sheet.title}
            className="glass relative w-full max-w-md rounded-t-[32px] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-big sm:rounded-[32px]"
            style={{ background: "var(--surface)" }}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => i.offset.y > 90 && close()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
            <div className="px-2 pb-2">
              <p className="eyebrow">Options</p>
              <h3 className="truncate text-lg font-bold">{sheet.title}</h3>
              {sheet.subtitle && <p className="truncate text-sm text-muted">{sheet.subtitle}</p>}
            </div>
            <div className="max-h-[55dvh] overflow-y-auto">
              {sheet.actions.map((a, i) => (
                <button
                  key={i}
                  className={cn("flex min-h-12 w-full items-center rounded-2xl px-3 py-3 text-left text-[15px] font-medium hover:bg-surface2 active:bg-surface2", a.danger && "text-red-600 dark:text-red-400")}
                  onClick={() => {
                    close();
                    setTimeout(() => void a.run(), 80);
                  }}
                >
                  <span className="line-clamp-2">{a.label}</span>
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function AskDialog() {
  const ask = useUI((s) => s.ask);
  const close = useUI((s) => s.closeAsk);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ask) setTimeout(() => ref.current?.select(), 60);
  }, [ask]);
  const submit = () => {
    const v = ref.current?.value.trim();
    if (!v || !ask) return;
    close();
    ask.onSubmit(v);
  };
  return (
    <AnimatePresence>
      {ask && (
        <motion.div className="fixed inset-0 z-[85] grid place-items-center p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label="Cancel" className="absolute inset-0 bg-black/40" onClick={close} />
          <motion.form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="card relative w-full max-w-sm p-5"
            initial={{ scale: 0.94, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
          >
            <h3 className="text-lg font-bold">{ask.title}</h3>
            <input
              ref={ref}
              defaultValue={ask.initial}
              placeholder={ask.placeholder}
              maxLength={80}
              className="mt-3 h-12 w-full rounded-2xl bg-surface2 px-4 text-[15px] outline-none ring-accent focus:ring-2"
              aria-label={ask.title}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={close} className="press h-11 rounded-full px-5 text-sm font-semibold text-muted">
                Cancel
              </button>
              <button type="submit" className="press h-11 rounded-full bg-accent px-6 text-sm font-semibold text-accentfg">
                {ask.confirm ?? "Save"}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
