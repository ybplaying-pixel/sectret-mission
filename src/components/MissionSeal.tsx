"use client";

import { motion } from "framer-motion";
import { Eye, Fingerprint } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * The sealed mission card: content stays hidden until you press and hold,
 * so nobody reads your mission over your shoulder.
 */
export function MissionSeal({
  children, label = "Press and hold to read your mission", className, accent = "volt",
}: { children: ReactNode; label?: string; className?: string; accent?: "volt" | "flare" | "amber" }) {
  const [holding, setHolding] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = holding || pinned;

  const ring = { volt: "ring-volt/50", flare: "ring-flare/50", amber: "ring-amber/50" }[accent];

  return (
    <div className={className}>
      <div
        role="button"
        tabIndex={0}
        aria-pressed={open}
        aria-label={open ? "Mission visible" : label}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          setHolding(true);
        }}
        onPointerUp={() => setHolding(false)}
        onPointerCancel={() => setHolding(false)}
        onPointerLeave={() => setHolding(false)}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            setHolding(true);
          }
        }}
        onKeyUp={() => setHolding(false)}
        className={cn(
          "relative isolate cursor-pointer touch-none overflow-hidden rounded-[1.75rem] bg-gradient-to-b from-deck-2 to-deck p-6 ring-1 select-none",
          open ? ring : "ring-seam",
        )}
        style={{ WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
      >
        {/* Hidden (not just blurred) while sealed: blur alone leaves big titles legible. */}
        <motion.div
          animate={{ opacity: open ? 1 : 0 }}
          transition={{ duration: 0.15 }}
          aria-hidden={!open}
          className={cn(!open && "invisible")}
        >
          {children}
        </motion.div>

        {!open && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 overflow-hidden text-center">
            <div className="pointer-events-none absolute inset-x-0 h-24 animate-scan bg-gradient-to-b from-transparent via-volt/15 to-transparent" />
            <Fingerprint className="size-12 text-volt" strokeWidth={1.5} aria-hidden />
            <p className="max-w-[16rem] text-sm font-semibold text-text">{label}</p>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => setPinned((p) => !p)}
        className="mx-auto mt-2 flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-fog hover:text-text"
      >
        <Eye className="size-3.5" aria-hidden />
        {pinned ? "Hide again" : "Keep it open"}
      </button>
    </div>
  );
}
