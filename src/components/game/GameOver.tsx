"use client";

import { Award, Sparkles } from "lucide-react";
import { Shell } from "@/components/brand";
import { Avatar, ButtonLink, Panel } from "@/components/ui";
import type { GameHook } from "./hook";

export function GameOver({ game }: { game: GameHook }) {
  const s = game.state!;
  const ranking = [...s.participants].filter((p) => p.xp !== null).sort((a, b) => (b.xp ?? 0) - (a.xp ?? 0));

  return (
    <Shell>
      <section className="mt-8 text-center">
        <Sparkles className="mx-auto size-10 text-volt" aria-hidden />
        <h1 className="mt-4 font-display text-3xl font-bold">Game over</h1>
        <p className="mx-auto mt-2 max-w-xs text-fog">Every secret from {s.game.title} is about to come out.</p>
        <ButtonLink href={`/game/${s.game.id}/wrapped`} className="mt-6 w-full">Watch the reveal</ButtonLink>
      </section>

      <Panel className="mt-8">
        <h2 className="font-display text-base font-semibold">Final XP</h2>
        <ol className="mt-3 space-y-2">
          {ranking.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3">
              <span className="w-5 text-right font-display text-sm text-fog tabular-nums">{i + 1}</span>
              <Avatar name={p.display_name} size={32} />
              <span className="flex-1 font-semibold">{p.display_name}{p.is_me && <span className="font-normal text-fog"> (you)</span>}</span>
              <span className="font-display tabular-nums">{p.xp} XP</span>
            </li>
          ))}
        </ol>
      </Panel>

      {s.achievements.length > 0 && (
        <Panel className="mt-4">
          <h2 className="font-display text-base font-semibold">Your awards</h2>
          <ul className="mt-3 space-y-3">
            {s.achievements.map((a) => (
              <li key={a.code} className="flex gap-3">
                <Award className="mt-0.5 size-5 shrink-0 text-amber" aria-hidden />
                <span><span className="block font-semibold">{a.title}</span><span className="text-sm text-fog">{a.description}</span></span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="mt-8 grid gap-3">
        <ButtonLink href="/create" variant="secondary">Start a new game</ButtonLink>
        <ButtonLink href="/" variant="ghost">Back to start</ButtonLink>
      </div>
    </Shell>
  );
}
