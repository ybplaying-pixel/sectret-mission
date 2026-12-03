"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import Link from "next/link";
import {
  createContext, useCallback, useContext, useEffect, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n";

/* ------------------------------------------------------------------ Button */
type Variant = "primary" | "secondary" | "ghost" | "danger" | "success";

const variants: Record<Variant, string> = {
  primary:
    "bg-gradient-to-r from-volt-deep via-volt to-pulse text-white shadow-[0_8px_30px_-8px_rgb(157_107_255/0.7)] hover:brightness-110",
  secondary: "bg-deck-2 text-text ring-1 ring-seam hover:ring-volt/60",
  ghost: "bg-transparent text-fog hover:text-text hover:bg-deck-2",
  danger: "bg-flare/15 text-flare ring-1 ring-flare/40 hover:bg-flare/25",
  success: "bg-mint/15 text-mint ring-1 ring-mint/40 hover:bg-mint/25",
};

export function Button({
  variant = "primary", loading, className, children, disabled, size = "lg", ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; size?: "md" | "lg" }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(
        "relative inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100",
        size === "lg" ? "min-h-14 px-6 text-base" : "min-h-11 px-4 text-sm",
        variants[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function ButtonLink({
  href, variant = "primary", className, children,
}: { href: string; variant?: Variant; className?: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl px-6 text-base font-semibold transition active:scale-[0.98]",
        variants[variant],
        className,
      )}
    >
      {children}
    </Link>
  );
}

/* ------------------------------------------------------------------ Surfaces */
export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-3xl bg-deck/80 p-5 ring-1 ring-seam backdrop-blur", className)}>{children}</div>;
}

export function Badge({
  tone = "neutral", children, className,
}: { tone?: "neutral" | "volt" | "mint" | "flare" | "amber" | "pulse"; children: ReactNode; className?: string }) {
  const tones = {
    neutral: "bg-deck-2 text-fog ring-seam",
    volt: "bg-volt/15 text-volt ring-volt/40",
    mint: "bg-mint/12 text-mint ring-mint/40",
    flare: "bg-flare/12 text-flare ring-flare/40",
    amber: "bg-amber/12 text-amber ring-amber/40",
    pulse: "bg-pulse/15 text-pulse ring-pulse/40",
  } as const;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1", tones[tone], className)}>
      {children}
    </span>
  );
}

export function Spinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-fog" role="status">
      <Loader2 className="size-7 animate-spin text-volt" aria-hidden />
      <span className="text-sm">{label ?? t("Loading")}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ Inputs */
export function Field({
  label, hint, error, className, ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-semibold text-text">{label}</span>
      <input
        {...rest}
        className="h-14 w-full rounded-2xl bg-ink/70 px-4 text-lg text-text ring-1 ring-seam outline-none transition placeholder:text-fog/60 focus:ring-2 focus:ring-volt"
      />
      {hint && !error && <span className="mt-1.5 block text-sm text-fog">{hint}</span>}
      {error && <span className="mt-1.5 block text-sm text-flare">{error}</span>}
    </label>
  );
}

export function Toggle({
  label, description, checked, onChange, disabled,
}: { label: string; description?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 py-3 text-left disabled:opacity-50"
    >
      <span>
        <span className="block font-semibold">{label}</span>
        {description && <span className="block text-sm text-fog">{description}</span>}
      </span>
      <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition", checked ? "bg-volt" : "bg-seam")}>
        <span className={cn("absolute top-1 size-5 rounded-full bg-white transition", checked ? "left-6" : "left-1")} />
      </span>
    </button>
  );
}

export function Stepper({
  label, value, min, max, onChange, suffix,
}: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; suffix?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span className="font-semibold">{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={t("Decrease {label}", { label })} onClick={() => onChange(Math.max(min, value - 1))}
          className="size-10 rounded-xl bg-deck-2 text-lg ring-1 ring-seam disabled:opacity-40" disabled={value <= min}>−</button>
        <span className="w-16 text-center font-display text-lg tabular-nums">{value}{suffix}</span>
        <button type="button" aria-label={t("Increase {label}", { label })} onClick={() => onChange(Math.min(max, value + 1))}
          className="size-10 rounded-xl bg-deck-2 text-lg ring-1 ring-seam disabled:opacity-40" disabled={value >= max}>+</button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Sheet (bottom modal) */
export function Sheet({
  open, onClose, title, children,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { t } = useI18n();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
          <motion.button
            aria-label={t("Close")}
            className="absolute inset-0 bg-ink/80 backdrop-blur-sm"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className="safe-bottom relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] bg-deck p-5 ring-1 ring-seam sm:rounded-[2rem]"
          >
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-semibold">{title}</h2>
              <button onClick={onClose} aria-label={t("Close")} className="grid size-10 place-items-center rounded-xl text-fog hover:bg-deck-2 hover:text-text">
                <X className="size-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ Toasts */
type Toast = { id: number; text: string; tone: "info" | "good" | "bad" };
const ToastCtx = createContext<(text: string, tone?: Toast["tone"]) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="safe-top pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}
              className={cn(
                "pointer-events-auto w-full max-w-md rounded-2xl px-4 py-3 text-sm font-semibold shadow-2xl ring-1 backdrop-blur",
                t.tone === "good" && "bg-mint/15 text-mint ring-mint/40",
                t.tone === "bad" && "bg-flare/15 text-flare ring-flare/40",
                t.tone === "info" && "bg-deck-2/95 text-text ring-seam",
              )}
            >
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/* ------------------------------------------------------------------ Avatar */
const AVATAR_COLORS = ["#9d6bff", "#3d7bff", "#2ee6a6", "#ffc24b", "#ff4d6d", "#4dd8ff", "#ff8a4d", "#c76bff"];
export function Avatar({ name, size = 40, dim }: { name: string; size?: number; dim?: boolean }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const color = AVATAR_COLORS[h % AVATAR_COLORS.length];
  return (
    <span
      aria-hidden
      className={cn("inline-grid shrink-0 place-items-center rounded-full font-display font-bold text-ink", dim && "opacity-40")}
      style={{ width: size, height: size, background: color, fontSize: size * 0.42 }}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/* ------------------------------------------------------------------ Countdown */
export function useTicker(ms = 1000) {
  const [, setT] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setT((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

export function formatDuration(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}
