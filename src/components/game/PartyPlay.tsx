"use client";

import { motion } from "framer-motion";
import { CheckCircle2, Clock, Crosshair, Hourglass, ShieldAlert, Trophy } from "lucide-react";
import { useState } from "react";
import { Shell } from "@/components/brand";
import { MissionSeal } from "@/components/MissionSeal";
import { Badge, Button, Panel, Sheet, formatDuration, useTicker, useToast } from "@/components/ui";
import { cn } from "@/lib/cn";
import { CATEGORY_LABEL } from "@/lib/types";
import type { GameHook } from "./hook";
import { AccuseSheet, Countdown, DifficultyBadge, EndGameButton, Logbook, Tabs } from "./shared";

type Tab = "mission" | "accuse" | "log";

export function PartyPlay({ game }: { game: GameHook }) {
  const s = game.state!;
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("mission");
  const [accuseOpen, setAccuseOpen] = useState(false);
  const [confirmDone, setConfirmDone] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  useTicker(1000);

  const m = s.my_mission;
  const pending = s.my_accusations.find((a) => a.status === "pending");
  const targets = s.participants.filter((p) => !p.is_me && p.status === "active");
  const canCompleteIn = m ? (new Date(m.can_complete_at).getTime() - game.now()) / 1000 : 0;
  const cooldownLeft = s.me.last_accusation_at && !s.game.test_mode
    ? 30 - (game.now() - new Date(s.me.last_accusation_at).getTime()) / 1000 : 0;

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

  const missionNumber = Math.min(s.me.completed + s.me.discovered + (m ? 1 : 0), s.me.slots);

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
      {/* status strip */}
      <div className="mt-1 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-deck/70 px-2 py-2.5 ring-1 ring-seam">
          <p className="text-xs text-fog">Mission</p>
          <p className="font-display text-lg font-semibold tabular-nums">{missionNumber}/{s.me.slots}</p>
        </div>
        <div className="rounded-2xl bg-deck/70 px-2 py-2.5 ring-1 ring-seam">
          <p className="text-xs text-fog">Accusations</p>
          <p className="flex h-7 items-center justify-center gap-1.5" aria-label={`${s.me.accusations_left} of 2 left`}>
            {[0, 1].map((i) => (
              <span key={i} className={cn("size-3 rounded-full", i < s.me.accusations_left ? "bg-flare" : "bg-seam")} />
            ))}
          </p>
        </div>
        <div className="rounded-2xl bg-deck/70 px-2 py-2.5 ring-1 ring-seam">
          <p className="text-xs text-fog">{s.game.ends_at ? "Time left" : "Time"}</p>
          <p className="font-display text-lg font-semibold">
            {s.game.ends_at ? <Countdown to={s.game.ends_at} now={game.now} /> : "Open"}
          </p>
        </div>
      </div>

      {/* incoming accusations: answer honestly */}
      {s.incoming_accusations.map((a) => (
        <motion.div key={a.id} initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          className="mt-4 rounded-3xl bg-flare/10 p-5 ring-1 ring-flare/50">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 size-6 shrink-0 text-flare" aria-hidden />
            <div>
              <p className="font-display text-lg font-semibold">{a.by} is accusing you</p>
              <p className="mt-1 text-sm text-text/80">Did {a.by} guess your current mission? Be honest. It all comes out in the reveal.</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="danger" size="md" loading={busy === `yes-${a.id}`}
              onClick={() => confirm(`Admit that ${a.by} found you out? Your mission will be revealed to them.`) &&
                run(`yes-${a.id}`, "respond_accusation", { p_accusation: a.id, p_correct: true })}>
              They got me
            </Button>
            <Button variant="success" size="md" loading={busy === `no-${a.id}`}
              onClick={() => run(`no-${a.id}`, "respond_accusation", { p_accusation: a.id, p_correct: false }, "Phew. Your secret is safe.")}>
              Wrong guess
            </Button>
          </div>
        </motion.div>
      ))}

      <div className="mt-5">
        <Tabs<Tab>
          value={tab} onChange={setTab}
          tabs={[
            { id: "mission", label: "Mission" },
            { id: "accuse", label: "Accuse", badge: pending ? 1 : 0 },
            { id: "log", label: "Logbook" },
          ]}
        />
      </div>

      <div className="mt-5 flex-1">
        {tab === "mission" && (
          m ? (
            <motion.div key={m.assignment_id} initial={{ rotateX: 70, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }}
              transition={{ type: "spring", damping: 18 }} style={{ transformPerspective: 900 }}>
              <MissionSeal>
                <div className="flex flex-wrap items-center gap-2">
                  <DifficultyBadge d={m.difficulty} />
                  <Badge>{CATEGORY_LABEL[m.category]}</Badge>
                  <Badge tone="volt">+{m.xp_reward} XP</Badge>
                </div>
                <h1 className="mt-4 font-display text-[1.75rem] leading-tight font-bold">{m.title}</h1>
                <p className="mt-3 text-lg leading-relaxed text-text/90">{m.description}</p>
                {m.instructions && <p className="mt-3 text-sm text-fog">{m.instructions}</p>}
                {m.completion_criteria && (
                  <p className="mt-3 rounded-xl bg-ink/50 p-3 text-sm text-text/80">
                    <span className="font-semibold">Done when: </span>{m.completion_criteria}
                  </p>
                )}
              </MissionSeal>
              <Button className="mt-4 w-full" variant="success"
                disabled={canCompleteIn > 0}
                onClick={() => setConfirmDone(true)}>
                {canCompleteIn > 0
                  ? <><Clock className="size-4" aria-hidden /> Available in {formatDuration(canCompleteIn)}</>
                  : <><CheckCircle2 className="size-5" aria-hidden /> I completed my mission</>}
              </Button>
              <p className="mt-2 text-center text-sm text-fog">
                {m.source === "discovery" ? "Fresh mission after being caught. Stay sharp." : "Act normal. Nobody should notice a thing."}
              </p>
            </motion.div>
          ) : (
            <Panel className="text-center">
              <Trophy className="mx-auto size-10 text-volt" aria-hidden />
              <p className="mt-3 font-display text-lg font-semibold">
                {s.me.completed + s.me.discovered >= s.me.slots ? "All your missions are done" : "No active mission"}
              </p>
              <p className="mt-1 text-fog">
                {s.me.completed} completed, {s.me.discovered} discovered. Keep watching the others and use your accusations wisely.
              </p>
            </Panel>
          )
        )}

        {tab === "accuse" && (
          <div className="space-y-4">
            <Panel>
              <p className="font-display text-lg font-semibold">Caught someone in the act?</p>
              <p className="mt-1 text-fog">
                Tell them out loud what you think their mission is, then accuse them here. They confirm on their phone whether you're right.
                Correct guesses earn 75 XP.
              </p>
              <Button variant="danger" className="mt-4 w-full"
                disabled={s.me.accusations_left <= 0 || !!pending || cooldownLeft > 0}
                onClick={() => setAccuseOpen(true)}>
                <Crosshair className="size-5" aria-hidden />
                {s.me.accusations_left <= 0 ? "No accusations left"
                  : pending ? "Waiting for an answer"
                  : cooldownLeft > 0 ? `Wait ${Math.ceil(cooldownLeft)}s`
                  : `Accuse someone (${s.me.accusations_left} left)`}
              </Button>
            </Panel>

            {pending && (
              <Panel className="ring-amber/50">
                <div className="flex items-center gap-3">
                  <Hourglass className="size-5 animate-pulse text-amber" aria-hidden />
                  <p className="flex-1">Waiting for <span className="font-semibold">{pending.accused}</span> to answer…</p>
                </div>
                <Button variant="ghost" size="md" className="mt-3 w-full" loading={busy === "cancel"}
                  onClick={() => run("cancel", "cancel_accusation", { p_accusation: pending.id }, "Accusation withdrawn. You got your attempt back.")}>
                  Withdraw accusation
                </Button>
              </Panel>
            )}

            {s.my_accusations.filter((a) => a.status !== "pending").map((a) => (
              <div key={a.id} className={cn("rounded-2xl p-4 ring-1",
                a.status === "correct" ? "bg-mint/10 ring-mint/40" : "bg-deck/70 ring-seam")}>
                <p className="font-semibold">
                  {a.status === "correct" && `You caught ${a.accused}`}
                  {a.status === "incorrect" && `${a.accused}: wrong guess`}
                  {a.status === "cancelled" && `Withdrawn: ${a.accused}`}
                  {a.status === "expired" && `Unanswered: ${a.accused}`}
                </p>
                {a.revealed_mission && (
                  <p className="mt-1 text-sm text-text/80">
                    Their mission was <span className="font-semibold">“{a.revealed_mission.title}”</span>: {a.revealed_mission.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === "log" && <Logbook game={game} />}
      </div>

      <AccuseSheet
        open={accuseOpen}
        onClose={() => setAccuseOpen(false)}
        players={targets}
        title="Who's on a mission?"
        intro="Say your guess out loud first. Once you accuse, it uses one of your two attempts."
        confirmLabel="Accuse"
        onConfirm={async (p) => {
          await game.act("accuse", { p_game: s.game.id, p_accused: p.id });
          toast(`Accusation sent to ${p.display_name}.`, "info");
          setTab("accuse");
        }}
      />

      <Sheet open={confirmDone} onClose={() => setConfirmDone(false)} title="Mission completed?">
        <p className="text-fog">Only confirm if you really pulled it off. Everyone sees what you did in the final reveal.</p>
        {m && <p className="mt-3 font-semibold">“{m.title}”</p>}
        <Button className="mt-5 w-full" variant="success" loading={busy === "done"}
          onClick={async () => {
            if (!m) return;
            await run("done", "complete_mission", { p_assignment: m.assignment_id }, `Mission complete! +${m.xp_reward} XP`);
            setConfirmDone(false);
          }}>
          Yes, I did it
        </Button>
      </Sheet>
    </Shell>
  );
}
