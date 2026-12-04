"use client";

import { motion } from "framer-motion";
import { CheckCircle2, Clock, Crosshair, Hourglass, Trophy } from "lucide-react";
import { useState } from "react";
import { Shell } from "@/components/brand";
import { MissionSeal } from "@/components/MissionSeal";
import { Badge, Button, Panel, Sheet, formatDuration, useTicker, useToast } from "@/components/ui";
import { cn } from "@/lib/cn";
import { CATEGORY_LABEL } from "@/lib/types";
import type { GameHook } from "./hook";
import { AccuseSheet, Countdown, DifficultyBadge, EndGameButton, IncomingAccusations, Logbook, Tabs } from "./shared";
import { useI18n } from "@/lib/i18n";

type Tab = "mission" | "accuse" | "log";

export function PartyPlay({ game }: { game: GameHook }) {
  const s = game.state!;
  const toast = useToast();
  const { t, mission } = useI18n();
  const [tab, setTab] = useState<Tab>("mission");
  const [accuseOpen, setAccuseOpen] = useState(false);
  const [confirmDone, setConfirmDone] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  useTicker(1000);

  const m = s.my_mission;
  const mt = m ? mission(m) : null;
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
      toast(e instanceof Error ? e.message : t("That didn't work."), "bad");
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
          <p className="text-xs text-fog">{t("Mission")}</p>
          <p className="font-display text-lg font-semibold tabular-nums">{missionNumber}/{s.me.slots}</p>
        </div>
        <div className="rounded-2xl bg-deck/70 px-2 py-2.5 ring-1 ring-seam">
          <p className="text-xs text-fog">{t("Accusations")}</p>
          <p className="flex h-7 items-center justify-center gap-1.5" aria-label={t("{n} of 2 left", { n: s.me.accusations_left })}>
            {[0, 1].map((i) => (
              <span key={i} className={cn("size-3 rounded-full", i < s.me.accusations_left ? "bg-flare" : "bg-seam")} />
            ))}
          </p>
        </div>
        <div className="rounded-2xl bg-deck/70 px-2 py-2.5 ring-1 ring-seam">
          <p className="text-xs text-fog">{s.game.ends_at ? t("Time left") : t("Time")}</p>
          <p className="font-display text-lg font-semibold">
            {s.game.ends_at ? <Countdown to={s.game.ends_at} now={game.now} /> : t("Open")}
          </p>
        </div>
      </div>

      <IncomingAccusations game={game} />

      <div className="mt-5">
        <Tabs<Tab>
          value={tab} onChange={setTab}
          tabs={[
            { id: "mission", label: t("Mission") },
            { id: "accuse", label: t("Accuse"), badge: pending ? 1 : 0 },
            { id: "log", label: t("Logbook") },
          ]}
        />
      </div>

      <div className="mt-5 flex-1">
        {tab === "mission" && (
          m ? (
            <motion.div key={m.assignment_id} initial={{ rotateX: 70, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }}
              transition={{ type: "spring", damping: 18 }} style={{ transformPerspective: 900 }}>
              <MissionSeal>
                {m.twist && (
                  <div className="mb-4 rounded-2xl bg-amber/15 p-3 ring-1 ring-amber/40">
                    <p className="font-display font-semibold text-amber">
                      {m.twist === "bait" ? t("Bait mission") : t("You're the suspect")}
                    </p>
                    <p className="mt-1 text-sm text-text/90">
                      {m.twist === "bait"
                        ? t("This mission is a trap. Don't really do it: make others think you're doing it. When someone accuses you with this mission, answer “They got me”: then you score and they fell for it.")
                        : t("You have no mission. Act suspicious so someone accuses you. Whatever they guess, the moment they accuse you, you score.")}
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <DifficultyBadge d={m.difficulty} />
                  <Badge>{t(CATEGORY_LABEL[m.category])}</Badge>
                  <Badge tone="volt">+{m.xp_reward} XP</Badge>
                </div>
                <h1 className="mt-4 font-display text-[1.75rem] leading-tight font-bold">{mt?.title}</h1>
                <p className="mt-3 text-lg leading-relaxed text-text/90">{mt?.description}</p>
                {m.instructions && <p className="mt-3 text-sm text-fog">{m.instructions}</p>}
                {m.completion_criteria && (
                  <p className="mt-3 rounded-xl bg-ink/50 p-3 text-sm text-text/80">
                    <span className="font-semibold">{t("Done when:")} </span>{m.completion_criteria}
                  </p>
                )}
              </MissionSeal>
              {m.twist ? (
                <p className="mt-4 text-center text-sm text-fog">{t("This one completes itself as soon as someone takes the bait.")}</p>
              ) : (
                <>
                  <Button className="mt-4 w-full" variant="success"
                    disabled={canCompleteIn > 0}
                    onClick={() => setConfirmDone(true)}>
                    {canCompleteIn > 0
                      ? <><Clock className="size-4" aria-hidden /> {t("Available in {time}", { time: formatDuration(canCompleteIn) })}</>
                      : <><CheckCircle2 className="size-5" aria-hidden /> {t("I completed my mission")}</>}
                  </Button>
                  <p className="mt-2 text-center text-sm text-fog">
                    {m.source === "discovery" ? t("Fresh mission after being caught. Stay sharp.") : t("Act normal. Nobody should notice a thing.")}
                  </p>
                </>
              )}
            </motion.div>
          ) : (
            <Panel className="text-center">
              <Trophy className="mx-auto size-10 text-volt" aria-hidden />
              <p className="mt-3 font-display text-lg font-semibold">
                {s.me.completed + s.me.discovered >= s.me.slots ? t("All your missions are done") : t("No active mission")}
              </p>
              <p className="mt-1 text-fog">
                {t("{done} completed, {caught} discovered. Keep watching the others and use your accusations wisely.", { done: s.me.completed, caught: s.me.discovered })}
              </p>
            </Panel>
          )
        )}

        {tab === "accuse" && (
          <div className="space-y-4">
            <Panel>
              <p className="font-display text-lg font-semibold">{t("Caught someone in the act?")}</p>
              <p className="mt-1 text-fog">
                {t("Pick a player and write down what you think their mission is. They see your guess and confirm on their phone whether you're right. Correct guesses earn 75 XP.")}
              </p>
              <Button variant="danger" className="mt-4 w-full"
                disabled={s.me.accusations_left <= 0 || !!pending || cooldownLeft > 0}
                onClick={() => setAccuseOpen(true)}>
                <Crosshair className="size-5" aria-hidden />
                {s.me.accusations_left <= 0 ? t("No accusations left")
                  : pending ? t("Waiting for an answer")
                  : cooldownLeft > 0 ? t("Wait {n}s", { n: Math.ceil(cooldownLeft) })
                  : t("Accuse someone ({n} left)", { n: s.me.accusations_left })}
              </Button>
            </Panel>

            {pending && (
              <Panel className="ring-amber/50">
                <div className="flex items-center gap-3">
                  <Hourglass className="size-5 animate-pulse text-amber" aria-hidden />
                  <p className="flex-1">{t("Waiting for {name} to answer…", { name: pending.accused })}</p>
                </div>
                {pending.guess && <p className="mt-2 text-sm text-text/80">{t("Your guess:")} “{pending.guess}”</p>}
                <Button variant="ghost" size="md" className="mt-3 w-full" loading={busy === "cancel"}
                  onClick={() => run("cancel", "cancel_accusation", { p_accusation: pending.id }, t("Accusation withdrawn. You got your attempt back."))}>
                  {t("Withdraw accusation")}
                </Button>
              </Panel>
            )}

            {s.my_accusations.filter((a) => a.status !== "pending").map((a) => (
              <div key={a.id} className={cn("rounded-2xl p-4 ring-1",
                a.status === "correct" ? "bg-mint/10 ring-mint/40" : "bg-deck/70 ring-seam")}>
                <p className="font-semibold">
                  {a.status === "correct" && t("You caught {name}", { name: a.accused })}
                  {a.status === "incorrect" && t("{name}: wrong guess", { name: a.accused })}
                  {a.status === "cancelled" && t("Withdrawn: {name}", { name: a.accused })}
                  {a.status === "expired" && t("Unanswered: {name}", { name: a.accused })}
                </p>
                {a.guess && <p className="mt-1 text-sm text-fog">{t("Your guess:")} “{a.guess}”</p>}
                {a.revealed_mission && (
                  <p className="mt-1 text-sm text-text/80">
                    {t("Their mission was")} <span className="font-semibold">“{mission(a.revealed_mission).title}”</span>: {mission(a.revealed_mission).description}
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
        title={t("Who's on a mission?")}
        intro={t("Pick a player and write down what you think their mission is. Each accusation uses one of your two attempts.")}
        confirmLabel={t("Accuse")}
        withGuess
        onConfirm={async (p, guess) => {
          await game.act("accuse", { p_game: s.game.id, p_accused: p.id, p_guess: guess });
          toast(t("Accusation sent to {name}.", { name: p.display_name }), "info");
          setTab("accuse");
        }}
      />

      <Sheet open={confirmDone} onClose={() => setConfirmDone(false)} title={t("Mission completed?")}>
        <p className="text-fog">{t("Only confirm if you really pulled it off. Everyone sees what you did in the final reveal.")}</p>
        {mt && <p className="mt-3 font-semibold">“{mt.title}”</p>}
        <Button className="mt-5 w-full" variant="success" loading={busy === "done"}
          onClick={async () => {
            if (!m) return;
            await run("done", "complete_mission", { p_assignment: m.assignment_id }, t("Mission complete! +{xp} XP", { xp: m.xp_reward }));
            setConfirmDone(false);
          }}>
          {t("Yes, I did it")}
        </Button>
      </Sheet>
    </Shell>
  );
}
