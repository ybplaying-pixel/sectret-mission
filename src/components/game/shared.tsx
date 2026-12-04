"use client";

import { motion } from "framer-motion";
import { CheckCircle2, Crosshair, Flag, ShieldAlert, Sparkles, Timer, XCircle } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, Button, Sheet, formatDuration, useTicker, useToast } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Difficulty, LogEvent, Participant } from "@/lib/types";
import type { GameHook } from "./hook";
import { useI18n } from "@/lib/i18n";

export function DifficultyBadge({ d }: { d: Difficulty }) {
  const { t } = useI18n();
  const tone = d === "easy" ? "mint" : d === "medium" ? "pulse" : "flare";
  return <Badge tone={tone}>{t(d[0].toUpperCase() + d.slice(1))}</Badge>;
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
  open, onClose, players, title, intro, confirmLabel, onConfirm, withGuess = false,
}: {
  open: boolean;
  onClose: () => void;
  players: Participant[];
  title: string;
  intro: string;
  confirmLabel: string;
  onConfirm: (p: Participant, guess: string) => Promise<void>;
  /** Party mode: the accuser writes down what they think the mission is. */
  withGuess?: boolean;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [guess, setGuess] = useState("");
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const target = players.find((p) => p.id === picked) ?? null;
  const ready = !!target && (!withGuess || guess.trim().length > 0);
  const reset = () => { setPicked(null); setGuess(""); };

  return (
    <Sheet open={open} onClose={() => { reset(); onClose(); }} title={title}>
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
      {players.length === 0 && <p className="mt-4 text-fog">{t("There's nobody you can accuse right now.")}</p>}
      {withGuess && target && (
        <label className="mt-5 block">
          <span className="text-sm font-semibold">{t("What do you think {name}'s mission is?", { name: target.display_name })}</span>
          <textarea
            value={guess}
            onChange={(e) => setGuess(e.target.value.slice(0, 200))}
            rows={3}
            maxLength={200}
            placeholder={t("e.g. Get someone to sing along with a song")}
            className="mt-2 w-full resize-none rounded-2xl bg-deck-2 px-4 py-3 text-text ring-1 ring-seam placeholder:text-fog/60 focus:outline-none focus:ring-flare"
          />
          <span className="mt-1 block text-right text-xs text-fog">{guess.length}/200</span>
        </label>
      )}
      <Button
        variant="danger"
        className="mt-5 w-full"
        disabled={!ready}
        loading={busy}
        onClick={async () => {
          if (!target) return;
          setBusy(true);
          try {
            await onConfirm(target, guess.trim());
            reset();
            onClose();
          } catch (e) {
            toast(e instanceof Error ? e.message : t("That didn't work."), "bad");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Crosshair className="size-5" aria-hidden />
        {target ? `${confirmLabel} ${target.display_name}` : t("Pick a player")}
      </Button>
    </Sheet>
  );
}

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

type T = (key: string, vars?: Record<string, unknown>) => string;

function describe(e: LogEvent, t: T, title: (x: string | null | undefined) => string): { text: string; icon: typeof Flag; tone: string } | null {
  const p = e.payload;
  const ti = title(p.title as string | undefined);
  switch (e.type) {
    case "game_created": return { text: t("{name} created the game", { name: p.host }), icon: Flag, tone: "text-fog" };
    case "player_joined": return { text: t("{name} joined", { name: p.name }), icon: Flag, tone: "text-fog" };
    case "player_rejoined": return { text: t("{name} is back", { name: p.name }), icon: Flag, tone: "text-fog" };
    case "player_left": return { text: t("{name} left", { name: p.name }), icon: Flag, tone: "text-fog" };
    case "host_changed": return { text: t("{name} is now the host", { name: p.name }), icon: Flag, tone: "text-fog" };
    case "game_started": return { text: t("The game started with {n} players", { n: p.players }), icon: Sparkles, tone: "text-volt" };
    case "round_started": return { text: t("Round {n} started", { n: p.round }), icon: Timer, tone: "text-pulse" };
    case "round_resolved": return { text: t("Round {n} ended", { n: p.round }), icon: Timer, tone: "text-pulse" };
    case "game_ended": return { text: t("The game ended"), icon: Flag, tone: "text-volt" };
    case "mission_assigned":
      return { text: p.source === "round" ? t("You chose “{title}”", { title: ti }) : t("New mission: “{title}”", { title: ti }), icon: Sparkles, tone: "text-volt" };
    case "mission_completed":
      return {
        text: p.pending_round
          ? t("You completed “{title}”. XP if you're not caught.", { title: ti })
          : t("You completed “{title}” (+{xp} XP)", { title: ti, xp: p.xp }),
        icon: CheckCircle2, tone: "text-mint",
      };
    case "duo_bonus": return { text: t("Secret bonus unlocked (+{xp} XP)", { xp: p.xp }), icon: Sparkles, tone: "text-mint" };
    case "accused":
      return { text: p.guess ? t("{by} accused you: “{guess}”", { by: p.by, guess: p.guess }) : t("{by} accused you", { by: p.by }), icon: Crosshair, tone: "text-flare" };
    case "accusation_made":
      return { text: p.guess ? t("You accused {name}: “{guess}”", { name: p.target, guess: p.guess }) : t("You accused {name}", { name: p.target }), icon: Crosshair, tone: "text-amber" };
    case "accusation_correct": return { text: t("You caught {name}: “{title}” (+{xp} XP)", { name: p.target, title: ti, xp: p.xp }), icon: CheckCircle2, tone: "text-mint" };
    case "accusation_incorrect": return { text: t("{name} wasn't up to what you thought", { name: p.target }), icon: XCircle, tone: "text-fog" };
    case "mission_discovered": return { text: t("{by} discovered “{title}”", { by: p.by, title: ti }), icon: XCircle, tone: "text-flare" };
    case "trap_sprung":
      return {
        text: p.twist === "bait"
          ? t("{by} fell for your bait (+{xp} XP)", { by: p.by, xp: p.xp })
          : t("{by} accused you: the suspect wins (+{xp} XP)", { by: p.by, xp: p.xp }),
        icon: Sparkles, tone: "text-mint",
      };
    case "accusation_survived": return { text: t("You survived {by}'s accusation", { by: p.by }), icon: CheckCircle2, tone: "text-mint" };
    default: return null;
  }
}

export function Logbook({ game }: { game: GameHook }) {
  const s = game.state!;
  const { t, title } = useI18n();
  const items = s.logbook.flatMap((e) => {
    const d = describe(e, t, title);
    return d ? [{ e, d }] : [];
  });
  return (
    <section aria-labelledby="logbook">
      <h2 id="logbook" className="font-display text-lg font-semibold">{t("Logbook")}</h2>
      <p className="text-sm text-fog">{t("Only you can see your own entries.")}</p>
      {items.length === 0 ? (
        <p className="mt-4 text-fog">{t("Nothing has happened yet.")}</p>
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
          {t("XP earned:")} {s.xp_history.map((x) => `+${x.amount}`).join(", ")} = <span className="font-semibold text-text">{s.me.xp} XP</span>
        </p>
      )}
    </section>
  );
}

export function EndGameButton({ game }: { game: GameHook }) {
  const s = game.state!;
  const toast = useToast();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  if (!s.me.is_host) return null;
  return (
    <Button
      variant="ghost" size="md" loading={busy}
      onClick={async () => {
        if (!confirm(t("End the game for everyone? This starts the reveal."))) return;
        setBusy(true);
        try {
          await game.act("end_game", { p_game: s.game.id });
        } catch (e) {
          toast(e instanceof Error ? e.message : t("Could not end the game."), "bad");
        } finally {
          setBusy(false);
        }
      }}
    >
      <Flag className="size-4" aria-hidden /> <span className="whitespace-nowrap">{t("End game")}</span>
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

/** Someone accused you: read their guess and answer honestly. Same in every game mode. */
export function IncomingAccusations({ game }: { game: GameHook }) {
  const s = game.state!;
  const toast = useToast();
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const quick = s.game.mode === "quick";

  async function answer(id: string, correct: boolean, ok?: string) {
    setBusy(`${correct ? "yes" : "no"}-${id}`);
    try {
      await game.act("respond_accusation", { p_accusation: id, p_correct: correct });
      if (ok) toast(ok, "good");
    } catch (e) {
      toast(e instanceof Error ? e.message : t("That didn't work."), "bad");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {s.incoming_accusations.map((a) => (
        <motion.div key={a.id} initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          className="mt-4 rounded-3xl bg-flare/10 p-5 ring-1 ring-flare/50">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 size-6 shrink-0 text-flare" aria-hidden />
            <div>
              <p className="font-display text-lg font-semibold">{t("{by} is accusing you", { by: a.by })}</p>
              {a.guess && (
                <p className="mt-2 rounded-xl bg-deck/70 px-3 py-2 font-semibold ring-1 ring-flare/30">“{a.guess}”</p>
              )}
              <p className="mt-2 text-sm text-text/80">{t("Is this your current mission? Be honest. It all comes out in the reveal.")}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="danger" size="md" loading={busy === `yes-${a.id}`}
              onClick={() => confirm(quick
                ? t("Admit that {by} guessed your mission? You'll be caught when the round ends.", { by: a.by })
                : t("Admit that {by} found you out? Your mission will be revealed to them.", { by: a.by }))
                && answer(a.id, true)}>
              {t("They got me")}
            </Button>
            <Button variant="success" size="md" loading={busy === `no-${a.id}`}
              onClick={() => answer(a.id, false, t("Phew. Your secret is safe."))}>
              {t("Wrong guess")}
            </Button>
          </div>
        </motion.div>
      ))}
    </>
  );
}
