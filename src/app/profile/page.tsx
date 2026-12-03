"use client";

import { Award, Settings } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Shell } from "@/components/brand";
import { Badge, ButtonLink, Panel, Spinner } from "@/components/ui";
import { LEVEL_TITLES as TITLES, levelFor } from "@/lib/progress";
import { call, ensureSession } from "@/lib/supabase";
import { tr, useI18n } from "@/lib/i18n";

interface Profile {
  id: string;
  display_name: string;
  is_admin: boolean;
  lifetime_xp: number;
  games_played: number;
  achievements: { code: string; title: string; awarded_at: string }[];
  games: { id: string; code: string; title: string; mode: string; status: string; created_at: string; xp: number }[];
}

export default function ProfilePage() {
  const [p, setP] = useState<Profile | null>(null);
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        await ensureSession();
        setP(await call<Profile>("ensure_profile", {}).then(() => call<Profile>("get_my_profile")));
      } catch (e) {
        setError(e instanceof Error ? e.message : tr("Could not load your stats."));
      }
    })();
  }, []);

  if (error) return <Shell><p className="mt-10 text-center text-flare">{error}</p></Shell>;
  if (!p) return <Shell><Spinner /></Shell>;

  const lv = levelFor(p.lifetime_xp);
  const title = TITLES[Math.min(TITLES.length - 1, lv.level - 1)];

  return (
    <Shell header={p.is_admin ? <Link href="/admin" className="flex items-center gap-1.5 text-sm text-fog hover:text-text"><Settings className="size-4" aria-hidden /> {t("Missions")}</Link> : undefined}>
      <h1 className="mt-4 font-display text-3xl font-bold">{p.display_name}</h1>
      <p className="text-fog">{t(title)}</p>

      <Panel className="mt-6">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-sm text-fog">{t("Level")}</p>
            <p className="font-display text-5xl leading-none font-bold">{lv.level}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-2xl font-semibold tabular-nums">{p.lifetime_xp} XP</p>
            <p className="text-sm text-fog">{t("{xp} XP to level {n}", { xp: lv.toNext, n: lv.level + 1 })}</p>
          </div>
        </div>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-seam" role="progressbar" aria-valuenow={Math.round(lv.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-gradient-to-r from-volt to-pulse" style={{ width: `${Math.round(lv.progress * 100)}%` }} />
        </div>
        <p className="mt-4 text-sm text-fog">{p.games_played === 1 ? t("1 game finished") : t("{n} games finished", { n: p.games_played })}</p>
      </Panel>

      <section className="mt-8">
        <h2 className="font-display text-lg font-semibold">{t("Awards")}</h2>
        {p.achievements.length === 0 ? (
          <p className="mt-2 text-fog">{t("Finish a game to start earning awards.")}</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {p.achievements.map((a, i) => (
              <li key={i}><Badge tone="amber" className="py-1 text-sm"><Award className="size-3.5" aria-hidden /> {t(a.title)}</Badge></li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="font-display text-lg font-semibold">{t("Your games")}</h2>
        {p.games.length === 0 ? (
          <div className="mt-3">
            <p className="text-fog">{t("You haven't played yet.")}</p>
            <ButtonLink href="/create" className="mt-4 w-full">{t("Create a game")}</ButtonLink>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {p.games.map((g) => (
              <li key={g.id}>
                <Link href={g.status === "ended" ? `/game/${g.id}/wrapped` : `/game/${g.id}`}
                  className="flex items-center gap-3 rounded-2xl bg-deck/70 px-4 py-3 ring-1 ring-seam hover:ring-volt/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{g.title}</span>
                    <span className="text-sm text-fog">{new Date(g.created_at).toLocaleDateString()} ({g.mode === "quick" ? t("quick rounds") : t("party")})</span>
                  </span>
                  <Badge tone={g.status === "ended" ? "neutral" : g.status === "active" ? "mint" : "pulse"}>
                    {g.status === "ended" ? `${g.xp} XP` : g.status === "active" ? t("Playing") : t("Lobby")}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Shell>
  );
}
