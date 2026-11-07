"use client";

import { Check, Copy, Crown, LogOut, Settings2, Share2, UserMinus } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Shell } from "@/components/brand";
import { Avatar, Badge, Button, Panel, useToast } from "@/components/ui";
import { cn } from "@/lib/cn";
import { CATEGORY_LABEL } from "@/lib/types";
import type { GameHook } from "./hook";
import { SettingsSheet } from "./SettingsSheet";

export function Lobby({ game }: { game: GameHook }) {
  const s = game.state!;
  const toast = useToast();
  const router = useRouter();
  const [origin, setOrigin] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => setOrigin(window.location.origin), []);
  const joinUrl = `${origin}/join?code=${s.game.code}`;

  const active = s.participants.filter((p) => p.status === "active");
  const min = s.game.test_mode ? 2 : 3;
  const enough = active.length >= min;
  const notReady = active.filter((p) => !p.is_ready && !p.is_host).length;

  async function run(key: string, fn: string, args: Record<string, unknown>) {
    setBusy(key);
    try {
      await game.act(fn, args);
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.", "bad");
    } finally {
      setBusy(null);
    }
  }

  async function share() {
    const text = `Join my Secret Mission game with code ${s.game.code}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Secret Mission", text, url: joinUrl });
        return;
      }
      await navigator.clipboard.writeText(joinUrl);
      toast("Invite link copied.", "good");
    } catch {
      /* share sheet dismissed */
    }
  }

  async function leave() {
    if (!confirm("Leave this game?")) return;
    await run("leave", "leave_game", { p_game: s.game.id });
    router.push("/");
  }

  const g = s.game;
  return (
    <Shell
      header={
        <button onClick={leave} className="flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm text-fog hover:text-text">
          <LogOut className="size-4" aria-hidden /> Leave
        </button>
      }
    >
      <p className="mt-2 text-fog">{g.mode === "quick" ? "Quick rounds" : "Party mode"} lobby</p>
      <h1 className="font-display text-2xl leading-tight font-bold">{g.title}</h1>

      <section aria-label="Invite players" className="mt-6 overflow-hidden rounded-[2rem] bg-gradient-to-br from-volt-deep/30 via-deck to-pulse/20 p-1 ring-1 ring-volt/30">
        <div className="rounded-[1.8rem] bg-deck/90 p-5">
          <div className="flex items-center gap-5">
            <div className="shrink-0 rounded-2xl bg-white p-2.5">
              {origin ? <QRCodeSVG value={joinUrl} size={112} level="M" /> : <div className="size-[112px]" />}
            </div>
            <div className="min-w-0">
              <p className="text-sm text-fog">Game code</p>
              <p className="font-display text-[2rem] leading-none font-bold tracking-[0.12em] tabular-nums" aria-label={`Game code ${g.code.split("").join(" ")}`}>
                {g.code}
              </p>
              <p className="mt-2 text-sm text-fog">Scan the QR code or enter the code on the join screen.</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" size="md" onClick={share}><Share2 className="size-4" aria-hidden /> Invite</Button>
            <Button
              variant="secondary" size="md"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(g.code);
                  toast("Code copied.", "good");
                } catch {
                  toast(`The code is ${g.code}`, "info");
                }
              }}
            >
              <Copy className="size-4" aria-hidden /> Copy code
            </Button>
          </div>
        </div>
      </section>

      <section aria-labelledby="players" className="mt-8">
        <div className="flex items-baseline justify-between">
          <h2 id="players" className="font-display text-lg font-semibold">Players</h2>
          <span className="text-sm text-fog">{active.length} {active.length === 1 ? "player" : "players"}</span>
        </div>
        <ul className="mt-3 space-y-2">
          {active.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-deck/70 px-3 py-2.5 ring-1 ring-seam">
              <span className="relative">
                <Avatar name={p.display_name} size={40} />
                <span
                  className={cn("absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-deck", p.online ? "bg-mint" : "bg-fog/50")}
                  title={p.online ? "Online" : "Offline"}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 truncate font-semibold">
                  {p.display_name}
                  {p.is_me && <span className="text-sm font-normal text-fog">(you)</span>}
                </span>
                <span className="text-xs text-fog">{p.online ? "Online" : "Offline"}</span>
              </span>
              {p.is_host ? (
                <Badge tone="volt"><Crown className="size-3" aria-hidden /> Host</Badge>
              ) : p.is_ready ? (
                <Badge tone="mint"><Check className="size-3" aria-hidden /> Ready</Badge>
              ) : (
                <Badge>Not ready</Badge>
              )}
              {s.me.is_host && !p.is_me && (
                <button
                  onClick={() => confirm(`Remove ${p.display_name} from the game?`) && run(`kick-${p.id}`, "kick_participant", { p_game: g.id, p_participant: p.id })}
                  aria-label={`Remove ${p.display_name}`}
                  className="grid size-9 place-items-center rounded-xl text-fog hover:bg-flare/10 hover:text-flare"
                >
                  <UserMinus className="size-4" aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
        {!enough && (
          <p className="mt-3 text-sm text-fog">Waiting for players. You need at least {min} to start.</p>
        )}
      </section>

      <Panel className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold">Settings</h2>
          {s.me.is_host && (
            <Button variant="ghost" size="md" onClick={() => setSettingsOpen(true)}>
              <Settings2 className="size-4" aria-hidden /> Change
            </Button>
          )}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          {g.mode === "party" ? (
            <>
              <div><dt className="text-fog">Missions per player</dt><dd className="font-semibold">{g.missions_per_player}</dd></div>
              <div><dt className="text-fog">Duo missions</dt><dd className="font-semibold">{g.duo_enabled ? "On" : "Off"}</dd></div>
              <div><dt className="text-fog">New mission when caught</dt><dd className="font-semibold">{g.reassign_on_discovery ? "Yes" : "No"}</dd></div>
            </>
          ) : (
            <>
              <div><dt className="text-fog">Round length</dt><dd className="font-semibold">{g.round_minutes} min</dd></div>
              <div><dt className="text-fog">Drinking rules</dt><dd className="font-semibold">{g.drinks_enabled ? "On" : "Off"}</dd></div>
            </>
          )}
          <div><dt className="text-fog">Time limit</dt><dd className="font-semibold">{g.duration_minutes ? `${g.duration_minutes} min` : "None"}</dd></div>
          {g.mode === "party" && (
            <div className="col-span-2">
              <dt className="text-fog">Categories</dt>
              <dd className="font-semibold">{g.categories.map((c) => CATEGORY_LABEL[c]).join(", ")}</dd>
            </div>
          )}
          {g.test_mode && <div className="col-span-2"><Badge tone="amber">Test mode</Badge></div>}
        </dl>
      </Panel>

      <div className="sticky bottom-0 mt-auto bg-gradient-to-t from-ink via-ink/95 to-transparent pt-6 safe-bottom">
        {s.me.is_host ? (
          <>
            <Button className="w-full" disabled={!enough} loading={busy === "start"}
              onClick={() => run("start", "start_game", { p_game: g.id })}>
              Start the game
            </Button>
            <p className="mt-2 text-center text-sm text-fog">
              {!enough
                ? `${min - active.length} more ${min - active.length === 1 ? "player" : "players"} needed`
                : notReady > 0
                  ? `${notReady} not ready yet. You can start anyway.`
                  : "Everyone is ready."}
            </p>
          </>
        ) : (
          <>
            <Button
              className="w-full"
              variant={s.me.is_ready ? "secondary" : "primary"}
              loading={busy === "ready"}
              onClick={() => run("ready", "set_ready", { p_game: g.id, p_ready: !s.me.is_ready })}
            >
              {s.me.is_ready ? "I'm not ready" : "I'm ready"}
            </Button>
            <p className="mt-2 text-center text-sm text-fog">The host starts the game when everyone is in.</p>
          </>
        )}
      </div>

      {s.me.is_host && <SettingsSheet game={game} open={settingsOpen} onClose={() => setSettingsOpen(false)} />}
    </Shell>
  );
}
