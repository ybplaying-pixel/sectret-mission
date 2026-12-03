"use client";

import { Martini, PartyPopper, Search, Users } from "lucide-react";
import Link from "next/link";
import { Shell } from "@/components/brand";
import { MissionSeal } from "@/components/MissionSeal";
import { ButtonLink } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

const steps = [
  { icon: Users, title: "Everyone joins on their phone", text: "Scan the QR code or type the six-letter code." },
  { icon: Search, title: "Pull off your secret mission", text: "Act normal. Get someone to say a word, swap seats, start a toast." },
  { icon: PartyPopper, title: "Accuse, deceive, reveal", text: "Catch the others in the act. At the end, see what everyone was up to." },
];

export default function Home() {
  const { t } = useI18n();
  return (
    <Shell header={<Link href="/profile" className="text-sm font-semibold text-fog hover:text-text">{t("My stats")}</Link>}>
      <section className="pt-6">
        <h1 className="font-display text-[2.6rem] leading-[1.02] font-bold tracking-tight">
          {t("Everyone has a secret. Yours is in here.")}
        </h1>
        <p className="mt-4 max-w-sm text-lg text-fog">
          {t("A party game for friends. Complete your mission without getting caught, and figure out what everyone else is plotting.")}
        </p>
      </section>

      <MissionSeal className="mt-8" label={t("Press and hold to peek at an example mission")}>
        <p className="text-sm font-semibold text-volt">{t("Your mission")}</p>
        <p className="mt-2 font-display text-2xl font-bold">{t("The Lighthouse")}</p>
        <p className="mt-2 text-text/90">{t("Say the word “lighthouse” three times tonight, naturally. Nobody may call you out on it.")}</p>
        <p className="mt-4 text-sm text-fog">{t("+100 XP if you pull it off")}</p>
      </MissionSeal>

      <div className="mt-8 grid gap-3">
        <ButtonLink href="/create">{t("Create a game")}</ButtonLink>
        <ButtonLink href="/join" variant="secondary">{t("Join a game")}</ButtonLink>
      </div>

      <section className="mt-12" aria-labelledby="how">
        <h2 id="how" className="font-display text-xl font-semibold">{t("How it works")}</h2>
        <ol className="mt-5 space-y-5">
          {steps.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-deck-2 font-display text-sm font-bold text-volt ring-1 ring-seam">
                {i + 1}
              </span>
              <div>
                <p className="font-semibold">{t(s.title)}</p>
                <p className="text-fog">{t(s.text)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12 grid gap-3 sm:grid-cols-2">
        <div className="rounded-3xl bg-deck/70 p-5 ring-1 ring-seam">
          <PartyPopper className="size-6 text-volt" aria-hidden />
          <p className="mt-3 font-semibold">{t("Party mode")}</p>
          <p className="mt-1 text-sm text-fog">{t("3 to 20 players. Everyone gets missions for the whole evening and two accusations to spend.")}</p>
        </div>
        <div className="rounded-3xl bg-deck/70 p-5 ring-1 ring-seam">
          <Martini className="size-6 text-pulse" aria-hidden />
          <p className="mt-3 font-semibold">{t("Quick rounds")}</p>
          <p className="mt-1 text-sm text-fog">{t("3 to 8 players. Each round one of you might be the agent, or a decoy, or nobody at all. Optional drinking rules.")}</p>
        </div>
      </section>
    </Shell>
  );
}
