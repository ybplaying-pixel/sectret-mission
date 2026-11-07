"use client";

import { motion } from "framer-motion";
import { CheckCircle2, Clock, Crosshair, Drama, Eye, SkipForward, Trophy, Wine } from "lucide-react";
import { useState } from "react";
import { Shell } from "@/components/brand";
import { MissionSeal } from "@/components/MissionSeal";
import { Avatar, Badge, Button, Panel, formatDuration, useTicker, useToast } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { LastRound } from "@/lib/types";
import type { GameHook } from "./hook";
import { AccuseSheet, Countdown, DifficultyBadge, EndGameButton, Logbook, Tabs } from "./shared";

type Tab = "round" | "log";

export function QuickPlay({ game }: { game: GameHook }) {
  const s = game.state!;
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("round");
  const [voteOpen, setVoteOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  useTicker(1000);

  const r = s.round;
  const m = s.my_mission;
  const targets = s.participants.filter((p) => !p.is_me && p.status === "active");
  const voted = r?.my_vote ? s.participants.find((p) => p.id === r.my_vote) : null;
  const recent = s.last_round && game.now() - new Date(s.last_round.resolved_at).getTime() < 90_000;
  const canCompleteIn = m ? (new Date(m.can_complete_at).getTime() - game.now()) / 1000 : 0;

  async function run(key: string, fn: string, args: Record<string, unknown>, ok?: string) {
    setBusy(key);
    try {
      await game.act(fn, args);
      if (ok) toast(ok, "good");
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.", "bad");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Shell
      compact
      header={
        <div className="flex items-center gap-2">
          <Badge tone="volt" className="text-sm whitespace-nowrap"><Trophy className="size-3.5" aria-hidden /> {s.me.xp} XP</Badge>
          <EndGameButton game={game} />
        </div>
      }
    >
      {r ? (
        <div className="mt-1 flex items-end justify-between">
          <div>
            <p className="text-fog">Round</p>
            <p className="font-display text-4xl leading-none font-bold">{r.number}</p>
          </div>
          <div className="text-right">
            <p className="text-fog">Time left</p>
            <Countdown to={r.ends_at} now={game.now} className="font-display text-4xl leading-none font-bold" />
          </div>
        </div>
      ) : (
        <Panel className="mt-2 text-center text-fog">Starting the next round…</Panel>
      )}

      {s.last_round && recent && <RoundResult round={s.last_round} highlight />}

      <div className="mt-5">
        <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: "round", label: "This round" }, { id: "log", label: "Logbook" }]} />
      </div>

      <div className="mt-5 flex-1">
        {tab === "round" && r && (
          <div className="space-y-4">
            <motion.div key={r.id} initial={{ rotateX: 70, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }}
              transition={{ type: "spring", damping: 18 }} style={{ transformPerspective: 900 }}>
              {/* Same label and shape for every role, so a glance at someone's screen gives nothing away */}
              <MissionSeal label="Press and hold to see your role this round">
                <div className="min-h-[25rem]">
                {r.my_role === "holder" && !m && !r.completed && (
                  <>
                    <p className="text-sm font-semibold text-volt">You're the agent this round</p>
                    <p className="mt-2 font-display text-xl font-bold">Choose your mission</p>
                    <p className="mt-1 text-sm text-fog">Tap “Keep it open” below to choose. Harder means more XP.</p>
                    <div className="mt-4 grid gap-2">
                      {(r.offers ?? []).map((o) => (
                        <button key={o.id} type="button" disabled={busy === `pick-${o.id}`}
                          onClick={() => run(`pick-${o.id}`, "choose_round_mission", { p_round: r.id, p_mission: o.id })}
                          className="rounded-2xl bg-ink/60 p-4 text-left ring-1 ring-seam transition hover:ring-volt">
                          <span className="flex items-center gap-2"><DifficultyBadge d={o.difficulty} /><Badge tone="volt">+{o.xp_reward} XP</Badge></span>
                          <span className="mt-2 block font-semibold">{o.title}</span>
                          <span className="block text-sm text-text/80">{o.description}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {r.my_role === "holder" && m && (
                  <>
                    <p className="text-sm font-semibold text-volt">You're the agent this round</p>
                    <div className="mt-3 flex gap-2"><DifficultyBadge d={m.difficulty} /><Badge tone="volt">+{m.xp_reward} XP</Badge></div>
                    <p className="mt-3 font-display text-2xl font-bold">{m.title}</p>
                    <p className="mt-2 text-lg text-text/90">{m.description}</p>
                    <Button variant="success" className="mt-5 w-full" disabled={canCompleteIn > 0} loading={busy === "done"}
                      onClick={() => run("done", "complete_mission", { p_assignment: m.assignment_id }, "Done! Now don't get caught before the round ends.")}>
                      {canCompleteIn > 0
                        ? <><Clock className="size-4" aria-hidden /> Available in {formatDuration(canCompleteIn)}</>
                        : <><CheckCircle2 className="size-5" aria-hidden /> I pulled it off</>}
                    </Button>
                    <p className="mt-2 text-center text-xs text-fog">Use “Keep it open” to tap the button.</p>
                  </>
                )}
                {r.my_role === "holder" && !m && r.completed && (
                  <>
                    <p className="text-sm font-semibold text-volt">You're the agent this round</p>
                    <p className="mt-2 font-display text-xl font-bold">Mission complete</p>
                    <p className="mt-1 text-fog">Play it cool until the timer runs out. If nobody catches you, you score.</p>
                  </>
                )}
                {r.my_role === "decoy" && (
                  <>
                    <p className="text-sm font-semibold text-amber">You're the decoy</p>
                    <p className="mt-2 font-display text-2xl font-bold">Look guilty</p>
                    <p className="mt-2 text-lg text-text/90">
                      You have no mission. Act just suspicious enough that someone accuses you. Every wrong accusation on you is +25 XP{s.game.drinks_enabled ? " and 2 sips to hand out" : ""}.
                    </p>
                  </>
                )}
                {r.my_role === "none" && (
                  <>
                    <p className="text-sm font-semibold text-fog">No role</p>
                    <p className="mt-2 font-display text-2xl font-bold">You're clean this round</p>
                    <p className="mt-2 text-lg text-text/90">
                      Watch everyone closely. Someone might be on a mission, someone might be faking it, or nobody is up to anything at all.
                    </p>
                  </>
                )}
                </div>
              </MissionSeal>
            </motion.div>

            <Panel>
              <p className="font-display text-lg font-semibold">Who's the agent?</p>
              <p className="mt-1 text-fog">
                One accusation per round. Votes are revealed when the round ends.
                {s.game.drinks_enabled && " A wrong accusation costs 2 sips."} If you think nobody has a mission, don't accuse.
              </p>
              {voted ? (
                <div className="mt-4 flex items-center gap-3 rounded-2xl bg-ink/60 p-3 ring-1 ring-seam">
                  <Avatar name={voted.display_name} size={36} />
                  <p className="flex-1">You accused <span className="font-semibold">{voted.display_name}</span></p>
                  <Eye className="size-5 text-fog" aria-hidden />
                </div>
              ) : (
                <Button variant="danger" className="mt-4 w-full" onClick={() => setVoteOpen(true)}>
                  <Crosshair className="size-5" aria-hidden /> Accuse someone
                </Button>
              )}
            </Panel>

            {s.me.is_host && (
              <Button variant="secondary" className="w-full" loading={busy === "next"}
                onClick={() => confirm("End this round now and start the next one?") && run("next", "next_round", { p_game: s.game.id })}>
                <SkipForward className="size-5" aria-hidden /> End round now
              </Button>
            )}

            {s.last_round && !recent && <RoundResult round={s.last_round} />}
          </div>
        )}
        {tab === "log" && <Logbook game={game} />}
      </div>

      <AccuseSheet
        open={voteOpen}
        onClose={() => setVoteOpen(false)}
        players={targets}
        title="Who's the agent?"
        intro="You get one accusation this round. Nobody sees it until the round ends."
        confirmLabel="Accuse"
        onConfirm={async (p) => {
          if (!r) return;
          await game.act("accuse", { p_game: s.game.id, p_accused: p.id });
          toast(`Locked in: ${p.display_name}.`, "info");
        }}
      />
    </Shell>
  );
}

function RoundResult({ round, highlight }: { round: LastRound; highlight?: boolean }) {
  const o = round.outcome;
  return (
    <motion.section
      initial={highlight ? { y: -10, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }}
      className={cn("mt-5 rounded-3xl p-5 ring-1", highlight ? "bg-gradient-to-br from-volt/15 to-pulse/10 ring-volt/50" : "bg-deck/70 ring-seam")}
      aria-label={`Round ${round.number} result`}
    >
      <div className="flex items-center gap-2">
        <Drama className="size-5 text-volt" aria-hidden />
        <h2 className="font-display text-base font-semibold">Round {round.number} result</h2>
      </div>
      {o.holder ? (
        <p className="mt-3 text-lg">
          <span className="font-semibold">{o.holder.name}</span> was the agent
          {o.mission && <> with “{o.mission.title}”</>}.
        </p>
      ) : (
        <p className="mt-3 text-lg">Nobody had a mission.</p>
      )}
      {o.decoy && <p className="mt-1 text-fog">{o.decoy.name} was the decoy.</p>}
      <ul className="mt-3 space-y-1.5">
        {o.lines.map((l, i) => (
          <li key={i} className={cn("flex gap-2 text-sm",
            l.kind === "good" && "text-mint", l.kind === "bad" && "text-flare", l.kind === "decoy" && "text-amber", l.kind === "info" && "text-text/80")}>
            {/sip/.test(l.text) ? <Wine className="mt-0.5 size-4 shrink-0" aria-hidden /> : <span className="mt-2 size-1.5 shrink-0 rounded-full bg-current" />}
            {l.text}
          </li>
        ))}
      </ul>
    </motion.section>
  );
}
