"use client";

import { useParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Shell } from "@/components/brand";
import { GameOver } from "@/components/game/GameOver";
import { Lobby } from "@/components/game/Lobby";
import { PartyPlay } from "@/components/game/PartyPlay";
import { QuickPlay } from "@/components/game/QuickPlay";
import { ButtonLink, Spinner, useToast } from "@/components/ui";
import { useGameState } from "@/hooks/useGameState";
import type { GameState } from "@/lib/types";

export default function GamePage() {
  const { id } = useParams<{ id: string }>();
  const game = useGameState(id);
  useNotifications(game.state);

  if (!game.state) {
    return (
      <Shell>
        {game.error ? (
          <div className="mt-16 text-center">
            <p className="font-display text-xl font-semibold">Can't open this game</p>
            <p className="mx-auto mt-2 max-w-xs text-fog">{game.error}</p>
            <div className="mt-6 grid gap-3">
              <ButtonLink href="/join">Join with a code</ButtonLink>
              <ButtonLink href="/" variant="ghost">Back to start</ButtonLink>
            </div>
          </div>
        ) : (
          <Spinner label="Opening the game" />
        )}
      </Shell>
    );
  }

  const s = game.state;
  if (s.me.status !== "active" && s.game.status !== "ended") {
    return (
      <Shell>
        <div className="mt-16 text-center">
          <p className="font-display text-xl font-semibold">You left this game</p>
          <p className="mx-auto mt-2 max-w-xs text-fog">Join again with code {s.game.code} to jump back in.</p>
          <div className="mt-6 grid gap-3">
            <ButtonLink href={`/join?code=${s.game.code}`}>Rejoin</ButtonLink>
            <ButtonLink href="/" variant="ghost">Back to start</ButtonLink>
          </div>
        </div>
      </Shell>
    );
  }

  if (s.game.status === "lobby") return <Lobby game={game} />;
  if (s.game.status === "ended") return <GameOver game={game} />;
  return s.game.mode === "quick" ? <QuickPlay game={game} /> : <PartyPlay game={game} />;
}

/** Turn state changes into small, clear notifications. */
function useNotifications(state: GameState | null) {
  const toast = useToast();
  const prev = useRef<GameState | null>(null);

  useEffect(() => {
    const p = prev.current;
    prev.current = state;
    if (!p || !state || p.game.id !== state.game.id) return;

    if (p.game.status === "lobby" && state.game.status === "active") {
      toast(state.game.mode === "quick" ? "Round 1 has started. Check your role." : "The game has started. Your mission is waiting.", "info");
    }
    if (p.game.status === "active" && state.game.status === "ended") toast("The game is over. Time for the reveal!", "info");

    const oldIn = new Set(p.incoming_accusations.map((a) => a.id));
    for (const a of state.incoming_accusations) {
      if (!oldIn.has(a.id)) toast(`${a.by} is accusing you! Answer on your screen.`, "bad");
    }
    const oldMine = new Map(p.my_accusations.map((a) => [a.id, a.status]));
    for (const a of state.my_accusations) {
      const was = oldMine.get(a.id);
      if (was === "pending" && a.status === "correct") toast(`Got them! ${a.accused} admitted it. +75 XP`, "good");
      if (was === "pending" && a.status === "incorrect") toast(`${a.accused} says you're wrong. No XP this time.`, "bad");
    }
    // XP from things the player didn't just do themselves (duo bonus, round results)
    const fresh = state.xp_history.slice(0, state.xp_history.length - p.xp_history.length);
    const passive = fresh.filter((x) => !["mission_completed", "accusation_correct"].includes(x.reason));
    const passiveXp = passive.reduce((n, x) => n + x.amount, 0);
    if (passiveXp > 0) {
      const why = passive.some((x) => x.reason === "duo_bonus") ? " Secret bonus unlocked!" : "";
      toast(`+${passiveXp} XP.${why}`, "good");
    }
    const wasDiscovered = state.me.discovered > p.me.discovered && state.game.mode === "party";
    if (wasDiscovered) {
      toast(state.my_mission ? "Your mission was discovered. Here's a new one." : "Your mission was discovered.", "bad");
    } else if (state.my_mission && p.my_mission && state.my_mission.assignment_id !== p.my_mission.assignment_id) {
      toast("You have a new mission.", "info");
    }
    if (state.round && p.round && state.round.id !== p.round.id) {
      toast(`Round ${state.round.number} has started. Check your role.`, "info");
    }
  }, [state, toast]);
}
