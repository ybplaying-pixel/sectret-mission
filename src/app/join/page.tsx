"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Shell } from "@/components/brand";
import { Button, Field, Spinner } from "@/components/ui";
import { loadName, saveName } from "@/lib/local";
import { call } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";

function JoinForm() {
  const router = useRouter();
  const { t } = useI18n();
  const params = useSearchParams();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fromLink = Boolean(params.get("code"));

  useEffect(() => {
    setName(loadName());
    const c = params.get("code");
    if (c) setCode(c.toUpperCase().slice(0, 6));
  }, [params]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await call<{ game_id: string }>("join_game", { p_code: code, p_display_name: name });
      saveName(name.trim());
      router.push(`/game/${r.game_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Could not join."));
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="mt-4 font-display text-3xl font-bold">{t("Join a game")}</h1>
      <p className="mt-2 text-fog">
        {fromLink ? t("You've been invited. Pick the name your friends know you by.") : t("Ask the host for the six-letter code.")}
      </p>
      <form onSubmit={submit} className="mt-8 space-y-6">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">{t("Game code")}</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="ABC234"
            aria-label={t("Game code")}
            className="h-20 w-full rounded-2xl bg-ink/70 text-center font-display text-4xl font-bold tracking-[0.3em] text-text uppercase ring-1 ring-seam outline-none placeholder:text-fog/30 focus:ring-2 focus:ring-volt"
            required
          />
        </label>
        <Field label={t("Your name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={24}
          autoComplete="nickname" placeholder={t("e.g. Sam")} required />
        {error && <p className="rounded-2xl bg-flare/10 p-3 text-sm text-flare ring-1 ring-flare/30" role="alert">{error}</p>}
        <Button type="submit" className="w-full" loading={busy} disabled={code.length !== 6 || !name.trim()}>
          {t("Join game")}
        </Button>
      </form>
    </>
  );
}

export default function JoinPage() {
  return (
    <Shell>
      <Suspense fallback={<Spinner />}>
        <JoinForm />
      </Suspense>
    </Shell>
  );
}
