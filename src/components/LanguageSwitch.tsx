"use client";

import { cn } from "@/lib/cn";
import { LANGS, useI18n } from "@/lib/i18n";

/** Small NL / EN toggle, shown in every page header. */
export function LanguageSwitch({ className }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="group" aria-label={t("Language")} className={cn("flex rounded-full bg-deck-2 p-0.5 ring-1 ring-seam", className)}>
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          onClick={() => setLang(l.code)}
          aria-pressed={lang === l.code}
          aria-label={l.label}
          className={cn(
            "rounded-full px-2.5 py-1 text-xs font-bold uppercase transition",
            lang === l.code ? "bg-volt/20 text-text" : "text-fog hover:text-text",
          )}
        >
          {l.code}
        </button>
      ))}
    </div>
  );
}
