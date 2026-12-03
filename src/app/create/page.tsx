"use client";

import { Martini, PartyPopper } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Shell } from "@/components/brand";
import { Button, Field } from "@/components/ui";
import { cn } from "@/lib/cn";
import { loadName, saveName } from "@/lib/local";
import { call } from "@/lib/supabase";
import type { GameMode } from "@/lib/types";
import { useI18n } from "@/lib/i18n";

export default function CreatePage() {
  const router = useRouter();
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<GameMode>("party");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setName(loadName()), []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await call<{ game_id: string }>("create_game", {
        p_display_name: name, p_title: title || null, p_mode: mode,
      });
      saveName(name.trim());
      router.push(`/game/${r.game_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Could not create the game."));
      setBusy(false);
    }
  }

  const modes = [
    { id: "party" as const, icon: PartyPopper, title: t("Party mode"), text: t("Everyone has a mission all evening. Best with 4 or more.") },
    { id: "quick" as const, icon: Martini, title: t("Quick rounds"), text: t("Short rounds, one secret agent at a time. Built for 3 to 6.") },
  ];

  return (
    <Shell>
      <h1 className="mt-4 font-display text-3xl font-bold">{t("Create a game")}</h1>
      <p className="mt-2 text-fog">{t("You'll be the host, and you play along with your own mission.")}</p>

      <form onSubmit={submit} className="mt-8 space-y-6">
        <Field label={t("Your name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={24}
          autoComplete="nickname" placeholder={t("e.g. Sam")} required />
        <Field label={t("Game title")} hint={t("Optional. Shown in the lobby and the final reveal.")} value={title}
          onChange={(e) => setTitle(e.target.value)} maxLength={40} placeholder={t("Saturday at Noor's")} />

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t("Game mode")}</legend>
          <div className="grid gap-3">
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                aria-pressed={mode === m.id}
                className={cn(
                  "flex items-start gap-4 rounded-2xl p-4 text-left ring-1 transition",
                  mode === m.id ? "bg-volt/10 ring-volt" : "bg-deck/70 ring-seam hover:ring-volt/50",
                )}
              >
                <m.icon className={cn("mt-0.5 size-6 shrink-0", mode === m.id ? "text-volt" : "text-fog")} aria-hidden />
                <span>
                  <span className="block font-semibold">{m.title}</span>
                  <span className="block text-sm text-fog">{m.text}</span>
                </span>
              </button>
            ))}
          </div>
        </fieldset>

        {error && <p className="rounded-2xl bg-flare/10 p-3 text-sm text-flare ring-1 ring-flare/30" role="alert">{error}</p>}
        <Button type="submit" className="w-full" loading={busy} disabled={!name.trim()}>{t("Create game")}</Button>
      </form>
    </Shell>
  );
}
