import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { LanguageSwitch } from "./LanguageSwitch";

export function Mark({ size = 36 }: { size?: number }) {
  // A sealed envelope with an eye-shaped seal: the game's whole idea in one glyph.
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <defs>
        <linearGradient id="sm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c4a6ff" />
          <stop offset="0.5" stopColor="#9d6bff" />
          <stop offset="1" stopColor="#3d7bff" />
        </linearGradient>
      </defs>
      <rect x="3" y="8" width="34" height="24" rx="5" fill="none" stroke="url(#sm-g)" strokeWidth="2.5" />
      <path d="M4 10l16 11 16-11" fill="none" stroke="url(#sm-g)" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="20" cy="21" r="5.5" fill="#070b1a" stroke="url(#sm-g)" strokeWidth="2.5" />
      <circle cx="20" cy="21" r="2" fill="#eaedff" />
    </svg>
  );
}

export function Wordmark({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <Link href="/" className={cn("inline-flex shrink-0 items-center gap-2.5", className)} aria-label="Secret Mission home">
      <Mark size={30} />
      {!compact && <span className="font-display text-[15px] font-semibold whitespace-nowrap tracking-tight">Secret Mission</span>}
    </Link>
  );
}

/** Mobile-first page column. `compact` shows only the mark (for busy in-game headers). */
export function Shell({
  children, header, className, wide, compact,
}: { children: ReactNode; header?: ReactNode; className?: string; wide?: boolean; compact?: boolean }) {
  return (
    <div className={cn("safe-top mx-auto flex min-h-dvh w-full flex-col px-4", wide ? "max-w-3xl" : "max-w-lg", className)}>
      <header className="flex h-14 items-center justify-between gap-3">
        <Wordmark compact={compact} />
        <div className="flex items-center gap-3">
          {header}
          <LanguageSwitch />
        </div>
      </header>
      <main className="flex flex-1 flex-col pb-8">{children}</main>
    </div>
  );
}
