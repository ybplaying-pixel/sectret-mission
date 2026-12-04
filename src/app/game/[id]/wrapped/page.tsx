"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, RotateCcw, Share2, X } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Mark } from "@/components/brand";
import { Avatar, Button, ButtonLink, Spinner, formatDuration, useToast } from "@/components/ui";
import { cn } from "@/lib/cn";
import { call, ensureSession } from "@/lib/supabase";
import type { Wrapped, WrappedPlayer } from "@/lib/types";
import { tr, useI18n } from "@/lib/i18n";

type Slide = { key: string; bg: string; body: ReactNode };
type I18n = ReturnType<typeof useI18n>;

const BGS = [
  "from-volt-deep via-[#2a1470] to-ink",
  "from-pulse via-[#12306e] to-ink",
  "from-[#5b21b6] via-[#1e1b4b] to-ink",
  "from-[#0e7490] via-[#0b2547] to-ink",
  "from-[#9d174d] via-[#2a0f3a] to-ink",
];

const STATUS: Record<string, { label: string; cls: string }> = {
  completed: { label: "Completed", cls: "bg-mint/20 text-mint" },
  discovered: { label: "Caught", cls: "bg-flare/20 text-flare" },
  expired: { label: "Unfinished", cls: "bg-white/10 text-fog" },
  active: { label: "Unfinished", cls: "bg-white/10 text-fog" },
};

function top(players: WrappedPlayer[], score: (p: WrappedPlayer) => number, filter: (p: WrappedPlayer) => boolean = () => true) {
  const pool = players.filter((p) => filter(p) && score(p) > 0);
  if (!pool.length) return null;
  const best = Math.max(...pool.map(score));
  return pool.filter((p) => score(p) === best);
}

function names(ps: WrappedPlayer[]) {
  const n = ps.map((p) => p.name);
  return n.length <= 1 ? n[0] : `${n.slice(0, -1).join(", ")} & ${n[n.length - 1]}`;
}

function buildSlides(w: Wrapped, { t, mission, title }: I18n): Slide[] {
  const slides: Omit<Slide, "bg">[] = [];
  const P = w.players;
  const minutes = Math.max(1, Math.round(w.totals.duration_seconds / 60));

  slides.push({
    key: "intro",
    body: (
      <>
        <Mark size={56} />
        <p className="mt-8 text-lg text-white/70">{w.game.title}</p>
        <h1 className="mt-2 font-display text-5xl leading-[1.02] font-bold">{t("Here's what really happened.")}</h1>
        <p className="mt-6 text-xl text-white/80">{minutes === 1
          ? t("{n} agents. 1 minute. Not one of them was acting normal.", { n: P.length })
          : t("{n} agents. {m} minutes. Not one of them was acting normal.", { n: P.length, m: minutes })}</p>
      </>
    ),
  });

  slides.push({
    key: "totals",
    body: (
      <>
        <p className="text-lg text-white/70">{t("Tonight in numbers")}</p>
        <dl className="mt-8 space-y-7">
          {[
            [w.totals.missions_completed, t(w.totals.missions_completed === 1 ? "mission pulled off" : "missions pulled off")],
            [w.totals.missions_discovered, t(w.totals.missions_discovered === 1 ? "agent caught red-handed" : "agents caught red-handed")],
            [w.totals.accusations, t(w.totals.accusations === 1 ? "accusation thrown" : "accusations thrown")],
            [w.totals.xp, t("XP earned in total")],
          ].map(([n, l]) => (
            <div key={String(l)}>
              <dt className="sr-only">{l}</dt>
              <dd className="font-display text-6xl font-bold tabular-nums">{n}</dd>
              <dd className="text-lg text-white/80">{l}</dd>
            </div>
          ))}
        </dl>
      </>
    ),
  });

  for (const p of P) {
    const shown = p.missions.filter((m) => w.game.mode === "party" || m.status !== "active");
    slides.push({
      key: `player-${p.id}`,
      body: (
        <>
          <div className="flex items-center gap-4">
            <Avatar name={p.name} size={60} />
            <div>
              <p className="font-display text-3xl font-bold">{p.name}</p>
              <p className="text-white/70">{p.xp} XP{p.is_host ? `, ${t("host")}` : ""}</p>
            </div>
          </div>
          <p className="mt-8 text-lg text-white/70">{shown.length ? t("Was secretly trying to…") : t("Had no missions. Or so they say.")}</p>
          <ul className="mt-4 space-y-3">
            {shown.slice(0, 5).map((m, i) => (
              <li key={i} className="rounded-2xl bg-white/8 p-4 ring-1 ring-white/10">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold">{mission(m).title}{m.round ? <span className="font-normal text-white/60"> ({t("round {n}", { n: m.round })})</span> : null}</p>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", STATUS[m.status].cls)}>{m.twist === "bait" ? t("Bait") : m.twist === "suspect" ? t("Suspect") : t(STATUS[m.status].label)}</span>
                </div>
                <p className="mt-1 text-sm text-white/75">{mission(m).description}</p>
                {m.duo_partner && <p className="mt-2 text-sm font-semibold text-amber">{t("Secretly linked with {name}", { name: m.duo_partner })}</p>}
              </li>
            ))}
          </ul>
        </>
      ),
    });
  }

  if (w.duos.length) {
    slides.push({
      key: "duos",
      body: (
        <>
          <p className="text-lg text-white/70">{t("Plot twist")}</p>
          <h2 className="mt-2 font-display text-4xl font-bold">{t("Secret partners")}</h2>
          <p className="mt-3 text-white/80">{t("They had linked missions and had no idea.")}</p>
          <ul className="mt-8 space-y-4">
            {w.duos.map((d) => (
              <li key={d.title} className="rounded-2xl bg-white/8 p-4 ring-1 ring-white/10">
                <p className="font-display text-xl font-semibold">{d.a.name} &amp; {d.b.name}</p>
                <p className="mt-1 text-sm text-white/75">{t("“{a}” and “{b}”", { a: title(d.a.mission), b: title(d.b.mission) })}</p>
                <p className="mt-2 text-sm font-semibold text-amber">{d.bonus_awarded ? t("Both pulled it off: duo bonus earned.") : t("They never completed the pair.")}</p>
              </li>
            ))}
          </ul>
        </>
      ),
    });
  }

  if (w.game.mode === "quick" && w.rounds.length) {
    slides.push({
      key: "rounds",
      body: (
        <>
          <p className="text-lg text-white/70">{t("Round by round")}</p>
          <ol className="mt-6 space-y-3">
            {w.rounds.slice(-8).map((r) => (
              <li key={r.number} className="flex gap-3">
                <span className="w-7 shrink-0 font-display text-lg font-bold text-white/60">{r.number}</span>
                <span className="text-white/90">
                  {r.outcome.holder
                    ? t(r.outcome.caught ? "{name} got caught" : r.outcome.completed ? "{name} got away with it" : "{name} fumbled the mission", { name: r.outcome.holder.name })
                      + (r.outcome.mission ? ` (“${title(r.outcome.mission.title)}”)` : "") + "."
                    : t("Nobody had a mission.")}
                  {r.outcome.decoy ? " " + t("{name} played decoy.", { name: r.outcome.decoy.name }) : ""}
                </span>
              </li>
            ))}
          </ol>
        </>
      ),
    });
  }

  if (w.accusations.length) {
    slides.push({
      key: "accusations",
      body: (
        <>
          <p className="text-lg text-white/70">{t("The accusations")}</p>
          <ul className="mt-6 space-y-3">
            {w.accusations.slice(0, 9).map((a, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className={cn("mt-2 size-2.5 shrink-0 rounded-full", a.status === "correct" ? "bg-mint" : a.hit_decoy ? "bg-amber" : "bg-flare")} />
                <span className="text-white/90">
                  {t(a.fooled ? "{accuser} accused {accused}, and fell into the trap."
                    : a.status === "correct" ? "{accuser} accused {accused}, and was right."
                    : a.hit_decoy ? "{accuser} accused {accused}, who was the decoy." : "{accuser} accused {accused}, and was wrong.",
                  { accuser: a.accuser, accused: a.accused })}
                  {a.guess && <span className="block text-sm text-white/60">“{a.guess}”</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      ),
    });
  }

  const awards: { title: string; who: WrappedPlayer[] | null; line: (p: WrappedPlayer) => string }[] = [
    { title: "The Mastermind", who: top(P, (p) => p.xp), line: (p) => t("{n} XP, the highest score of the night.", { n: p.xp }) },
    { title: "The Perfect Deceiver", who: top(P, (p) => p.completed, (p) => p.discovered === 0), line: (p) => t(p.completed === 1 ? "1 mission done without ever getting caught." : "{n} missions done without ever getting caught.", { n: p.completed }) },
    { title: "The Most Suspicious Player", who: top(P, (p) => p.times_accused), line: (p) => t(p.times_accused === 1 ? "Accused 1 time. Everyone had their eye on them." : "Accused {n} times. Everyone had their eye on them.", { n: p.times_accused }) },
    { title: "The Accusation Machine", who: top(P, (p) => p.accusations_made), line: (p) => t(p.accusations_made === 1 ? "Pointed the finger 1 time." : "Pointed the finger {n} times.", { n: p.accusations_made }) },
    { title: "The Sharp Eye", who: top(P, (p) => p.accusations_correct), line: (p) => t(p.accusations_correct === 1 ? "Caught 1 agent in the act." : "Caught {n} agents in the act.", { n: p.accusations_correct }) },
    { title: "Mission Impossible", who: top(P, (p) => p.discovered), line: (p) => t(p.discovered === 1 ? "Got caught 1 time. Subtlety: still loading." : "Got caught {n} times. Subtlety: still loading.", { n: p.discovered }) },
    { title: "Master of Disguise", who: top(P, (p) => p.decoy_hits), line: (p) => t(p.decoy_hits === 1 ? "Fooled 1 player as the decoy." : "Fooled {n} players as the decoy.", { n: p.decoy_hits }) },
    { title: "The Social Chaos Champion", who: top(P, (p) => p.accusations_made + p.times_accused + p.completed), line: () => t("In the middle of everything, all night long.") },
  ];
  for (const a of awards) {
    if (!a.who) continue;
    slides.push({
      key: `award-${a.title}`,
      body: (
        <>
          <p className="text-lg text-white/70">{t("And the award goes to")}</p>
          <div className="mt-10 flex -space-x-3">{a.who.map((p) => <Avatar key={p.id} name={p.name} size={72} />)}</div>
          <p className="mt-6 font-display text-5xl leading-[1.02] font-bold">{names(a.who)}</p>
          <p className="mt-4 font-display text-2xl font-semibold text-amber">{t(a.title)}</p>
          <p className="mt-3 text-lg text-white/80">{a.line(a.who[0])}</p>
        </>
      ),
    });
  }

  if (w.totals.fastest_completion) {
    const f = w.totals.fastest_completion;
    slides.push({
      key: "fastest",
      body: (
        <>
          <p className="text-lg text-white/70">{t("Fastest mission of the night")}</p>
          <p className="mt-8 font-display text-7xl font-bold tabular-nums">{formatDuration(f.seconds)}</p>
          <p className="mt-6 text-xl text-white/90">{t("{name} needed just that long for “{title}”.", { name: f.name, title: title(f.title) })}</p>
        </>
      ),
    });
  }

  slides.push({
    key: "final",
    body: (
      <>
        <p className="text-lg text-white/70">{t("Final standings")}</p>
        <ol className="mt-6 space-y-3">
          {P.map((p, i) => (
            <li key={p.id} className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5", i === 0 ? "bg-white/15 ring-1 ring-amber/60" : "bg-white/6")}>
              <span className="w-6 text-center font-display font-bold">{i + 1}</span>
              <Avatar name={p.name} size={36} />
              <span className="flex-1 font-semibold">{p.name}</span>
              <span className="font-display tabular-nums">{p.xp} XP</span>
            </li>
          ))}
        </ol>
      </>
    ),
  });

  return slides.map((s, i) => ({ ...s, bg: BGS[i % BGS.length] }));
}

export default function WrappedPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const i18n = useI18n();
  const { t } = i18n;
  const [data, setData] = useState<Wrapped | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [i, setI] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        await ensureSession();
        setData(await call<Wrapped>("get_wrapped", { p_game: id }));
      } catch (e) {
        setError(e instanceof Error ? e.message : tr("Could not load the reveal."));
      }
    })();
  }, [id]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const slides = useMemo(() => (data ? buildSlides(data, i18n) : []), [data, i18n.lang]);
  const last = slides.length - 1;
  const go = useCallback((d: number) => setI((x) => Math.min(last, Math.max(0, x + d))), [last]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  async function share() {
    if (!data) return;
    const winner = data.players[0];
    const text = `${data.game.title}: ${t("{done} secret missions pulled off, {caught} agents caught.", { done: data.totals.missions_completed, caught: data.totals.missions_discovered })} ${winner ? t("{name} won with {xp} XP.", { name: winner.name, xp: winner.xp }) : ""} #SecretMission`;
    try {
      if (navigator.share) await navigator.share({ title: "Secret Mission Wrapped", text });
      else {
        await navigator.clipboard.writeText(text);
        toast(t("Summary copied. Paste it in your group chat."), "good");
      }
    } catch {
      /* dismissed */
    }
  }

  if (error) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-xl font-semibold">{t("The reveal isn't available")}</p>
        <p className="mt-2 text-fog">{error}</p>
        <ButtonLink href={`/game/${id}`} className="mt-6" variant="secondary">{t("Back to the game")}</ButtonLink>
      </div>
    );
  }
  if (!data) return <Spinner label={t("Opening the files")} />;

  const slide = slides[i];
  return (
    <div className="fixed inset-0 overflow-hidden bg-ink">
      <AnimatePresence mode="popLayout">
        <motion.div
          key={slide.key}
          initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.35 }}
          className={cn("absolute inset-0 bg-gradient-to-b", slide.bg)}
        />
      </AnimatePresence>

      <div className="safe-top relative mx-auto flex h-full max-w-lg flex-col px-5">
        <div className="flex gap-1 pt-2" aria-hidden>
          {slides.map((s, k) => (
            <span key={s.key} className={cn("h-1 flex-1 rounded-full transition", k <= i ? "bg-white" : "bg-white/25")} />
          ))}
        </div>
        <div className="flex items-center justify-between py-3">
          <span className="font-display text-sm font-semibold text-white/80">Secret Mission Wrapped</span>
          <Link href={`/game/${id}`} aria-label={t("Close the reveal")} className="grid size-10 place-items-center rounded-xl text-white/80 hover:bg-white/10">
            <X className="size-5" />
          </Link>
        </div>

        <div className="relative flex-1 overflow-y-auto">
          {/* tap zones */}
          <button aria-label={t("Previous")} className="absolute inset-y-0 left-0 z-10 w-1/4" onClick={() => go(-1)} />
          <button aria-label={t("Next")} className="absolute inset-y-0 right-0 z-10 w-3/4" onClick={() => go(1)} />
          <AnimatePresence mode="wait">
            <motion.div
              key={slide.key}
              initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }}
              transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
              className="flex min-h-full flex-col justify-center pb-6 text-white"
            >
              {slide.body}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="safe-bottom relative z-20 flex items-center gap-2 pt-2">
          <button onClick={() => go(-1)} disabled={i === 0} aria-label={t("Previous slide")}
            className="grid size-12 place-items-center rounded-2xl bg-white/10 text-white disabled:opacity-30">
            <ChevronLeft className="size-5" />
          </button>
          {i === last ? (
            <>
              <Button className="flex-1" onClick={share}><Share2 className="size-4" aria-hidden /> {t("Share")}</Button>
              <Link href="/create" className="grid size-12 place-items-center rounded-2xl bg-white/10 text-white" aria-label={t("Start a new game")}>
                <RotateCcw className="size-5" />
              </Link>
            </>
          ) : (
            <button onClick={() => go(1)} className="flex h-12 flex-1 items-center justify-center gap-1 rounded-2xl bg-white/10 font-semibold text-white">
              {t("Tap to continue")} <ChevronRight className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
