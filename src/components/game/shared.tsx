"use client";

import { CheckCircle2, Crosshair, Flag, Sparkles, Timer, XCircle } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, Button, Sheet, formatDuration, useTicker, useToast } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Difficulty, LogEvent, Participant } from "@/lib/types";
import type { GameHook } from "./hook";

export function DifficultyBadge({ d }: { d: Difficulty }) {
  const tone = d === "easy" ? "mint" : d === "medium" ? "pulse" : "flare";
  return <Badge tone={tone}>{d[0].toUpperCase() + d.slice(1)}</Badge>;
}

export function Countdown({ to, now, className }: { to: string; now: () => number; className?: string }) {
  useTicker(1000);
  const left = (new Date(to).getTime() - now()) / 1000;
  return (
    <span className={cn("tabular-nums", left < 60 && "text-flare", className)} aria-live="off">
      {formatDuration(left)}
    </span>
  );
}

/** Pick a player to accuse. */
export function AccuseSheet({
  open, onClose, players, title, intro, confirmLabel, onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  players: Participant[];
  title: string;
  intro: string;
  confirmLabel: string;
  onConfirm: (p: Participant) => Promise<void>;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const target = players.find((p) => p.id === picked) ?? null;

  return (
    <Sheet open={open} onClose={() => { setPicked(null); onClose(); }} title={title}>
      <p className="text-fog">{intro}</p>
      <ul className="mt-4 grid gap-2">
        {players.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setPicked(p.id)}
              aria-pressed={picked === p.id}
              className={cn(
                "flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left ring-1 transition",
                picked === p.id ? "bg-flare/10 ring-flare" : "bg-deck-2 ring-seam hover:ring-flare/50",
              )}
            >
              <Avatar name={p.display_name} size={38} />
              <span className="flex-1 font-semibold">{p.display_name}</span>
              {picked === p.id && <Crosshair className="size-5 text-flare" aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
      {players.length === 0 && <p className="mt-4 text-fog">There's nobody you can accuse right now.</p>}
      <Button
        variant="danger"
        className="mt-5 w-full"
        disabled={!target}
        loading={busy}
        onClick={async () => {
          if (!target) return;
          setBusy(true);
          try {
            await onConfirm(target);
            setPicked(null);
            onClose();
          } catch (e) {
            toast(e instanceof Error ? e.message : "That didn't work.", "bad");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Crosshair className="size-5" aria-hidden />
        {target ? `${confirmLabel} ${target.display_name}` : "Pick a player"}
      </Button>
    </Sheet>
  );
}

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function describe(e: LogEvent): { text: string; icon: typeof Flag; tone: string } | null {
  const p = e.payload;
  switch (e.type) {
    case "game_created": return { text: `${p.host} created the game`, icon: Flag, tone: "text-fog" };
    case "player_joined": return { text: `${p.name} joined`, icon: Flag, tone: "text-fog" };
    case "player_rejoined": return { text: `${p.name} is back`, icon: Flag, tone: "text-fog" };
    case "player_left": return { text: `${p.name} left`, icon: Flag, tone: "text-fog" };
    case "host_changed": return { text: `${p.name} is now the host`, icon: Flag, tone: "text-fog" };
    case "game_started": return { text: `The game started with ${p.players} players`, icon: Sparkles, tone: "text-volt" };
    case "round_started": return { text: `Round ${p.round} started`, icon: Timer, tone: "text-pulse" };
    case "round_resolved": return { text: `Round ${p.round} ended`, icon: Timer, tone: "text-pulse" };
    case "game_ended": return { text: "The game ended", icon: Flag, tone: "text-volt" };
    case "mission_assigned":
      return { text: p.source === "round" ? `You chose “${p.title}”` : `New mission: “${p.title}”`, icon: Sparkles, tone: "text-volt" };
    case "mission_completed":
      return {
        text: p.pending_round ? `You completed “${p.title}”. XP if you're not caught.` : `You completed “${p.title}” (+${p.xp} XP)`,
        icon: CheckCircle2, tone: "text-mint",
      };
    case "duo_bonus": return { text: `Secret bonus unlocked (+${p.xp} XP)`, icon: Sparkles, tone: "text-mint" };
    case "accused": return { text: `${p.by} accused you`, icon: Crosshair, tone: "text-flare" };
    case "accusation_made": return { text: `You accused ${p.target}`, icon: Crosshair, tone: "text-amber" };
    case "accusation_correct": return { text: `You caught ${p.target}: “${p.title}” (+${p.xp} XP)`, icon: CheckCircle2, tone: "text-mint" };
    case "accusation_incorrect": return { text: `${p.target} wasn't up to what you thought`, icon: XCircle, tone: "text-fog" };
    case "mission_discovered": return { text: `${p.by} discovered “${p.title}”`, icon: XCircle, tone: "text-flare" };
    case "accusation_survived": return { text: `You survived ${p.by}'s accusation`, icon: CheckCircle2, tone: "text-mint" };
    default: return null;
  }
}

export function Logbook({ game }: { game: GameHook }) {
  const s = game.state!;
  const items = s.logbook.flatMap((e) => {
    const d = describe(e);
    return d ? [{ e, d }] : [];
  });
  return (
    <section aria-labelledby="logbook">
      <h2 id="logbook" className="font-display text-lg font-semibold">Logbook</h2>
      <p className="text-sm text-fog">Only you can see your own entries.</p>
      {items.length === 0 ? (
        <p className="mt-4 text-fog">Nothing has happened yet.</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {items.map(({ e, d }) => (
            <li key={e.id} className="flex gap-3">
              <d.icon className={cn("mt-0.5 size-4 shrink-0", d.tone)} aria-hidden />
              <span className="flex-1 text-sm">{d.text}</span>
              <span className="text-xs text-fog tabular-nums">{time(e.created_at)}</span>
            </li>
          ))}
        </ol>
      )}
      {s.xp_history.length > 0 && (
        <p className="mt-5 text-sm text-fog">
          XP earned: {s.xp_history.map((x) => `+${x.amount}`).join(", ")} = <span className="font-semibold text-text">{s.me.xp} XP</span>
        </p>
      )}
    </section>
  );
}

export function EndGameButton({ game }: { game: GameHook }) {
  const s = game.state!;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!s.me.is_host) return null;
  return (
    <Button
      variant="ghost" size="md" loading={busy}
      onClick={async () => {
        if (!confirm("End the game for everyone? This starts the reveal.")) return;
        setBusy(true);
        try {
          await game.act("end_game", { p_game: s.game.id });
        } catch (e) {
          toast(e instanceof Error ? e.message : "Could not end the game.", "bad");
        } finally {
          setBusy(false);
        }
      }}
    >
      <Flag className="size-4" aria-hidden /> <span className="whitespace-nowrap">End game</span>
    </Button>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (t: T) => void; tabs: { id: T; label: string; badge?: number }[] }) {
  return (
    <div role="tablist" className="grid grid-flow-col gap-1 rounded-2xl bg-deck/80 p-1 ring-1 ring-seam">
      {tabs.map((t) => (
        <button
          key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cn("relative min-h-11 rounded-xl px-3 text-sm font-semibold transition", value === t.id ? "bg-deck-2 text-text ring-1 ring-seam" : "text-fog hover:text-text")}
        >
          {t.label}
          {!!t.badge && <span className="ml-1.5 rounded-full bg-flare px-1.5 text-xs text-white">{t.badge}</span>}
        </button>
      ))}
    </div>
  );
}
