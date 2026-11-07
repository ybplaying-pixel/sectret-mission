"use client";

import { useEffect, useState } from "react";
import { Button, Sheet, Stepper, Toggle, useToast } from "@/components/ui";
import { cn } from "@/lib/cn";
import { ALL_CATEGORIES, CATEGORY_LABEL, type Category, type Difficulty, type GameInfo } from "@/lib/types";
import type { GameHook } from "./hook";

const DURATIONS: (number | null)[] = [null, 30, 60, 90, 120, 180];

export function SettingsSheet({ game, open, onClose }: { game: GameHook; open: boolean; onClose: () => void }) {
  const g = game.state!.game;
  const toast = useToast();
  const [draft, setDraft] = useState<GameInfo>(g);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setDraft(game.state!.game);
  }, [open, game.state]);

  const set = <K extends keyof GameInfo>(k: K, v: GameInfo[K]) => setDraft((d) => ({ ...d, [k]: v }));

  function toggleCategory(c: Category) {
    const has = draft.categories.includes(c);
    if (has && draft.categories.length === 1) return;
    set("categories", has ? draft.categories.filter((x) => x !== c) : [...draft.categories, c]);
  }

  async function save() {
    setSaving(true);
    try {
      await game.act("update_settings", {
        p_game: g.id,
        p_settings: {
          title: draft.title,
          mode: draft.mode,
          missions_per_player: draft.missions_per_player,
          categories: draft.categories,
          duo_enabled: draft.duo_enabled,
          host_wants_duo: draft.host_wants_duo,
          reassign_on_discovery: draft.reassign_on_discovery,
          duration_minutes: draft.duration_minutes ?? "",
          test_mode: draft.test_mode,
          difficulty_filter: draft.difficulty_filter ?? "",
          round_minutes: draft.round_minutes,
          drinks_enabled: draft.drinks_enabled,
        },
      });
      toast("Settings saved.", "good");
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save.", "bad");
    } finally {
      setSaving(false);
    }
  }

  const chip = (active: boolean) =>
    cn("rounded-full px-3.5 py-2 text-sm font-semibold ring-1 transition", active ? "bg-volt/15 text-text ring-volt" : "bg-deck-2 text-fog ring-seam");

  return (
    <Sheet open={open} onClose={onClose} title="Game settings">
      <div className="space-y-5">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Game title</span>
          <input value={draft.title} maxLength={40} onChange={(e) => set("title", e.target.value)}
            className="h-12 w-full rounded-xl bg-ink/70 px-3 ring-1 ring-seam outline-none focus:ring-2 focus:ring-volt" />
        </label>

        <div>
          <p className="mb-2 text-sm font-semibold">Game mode</p>
          <div className="flex gap-2">
            <button type="button" className={chip(draft.mode === "party")} onClick={() => set("mode", "party")}>Party mode</button>
            <button type="button" className={chip(draft.mode === "quick")} onClick={() => set("mode", "quick")}>Quick rounds</button>
          </div>
        </div>

        <div className="divide-y divide-seam">
          {draft.mode === "party" ? (
            <>
              <Stepper label="Missions per player" value={draft.missions_per_player} min={1} max={10}
                onChange={(v) => set("missions_per_player", v)} />
              <Toggle label="Duo missions" description="Two players get linked missions without knowing it. Needs 4+ players."
                checked={draft.duo_enabled} onChange={(v) => set("duo_enabled", v)} />
              {draft.duo_enabled && (
                <Toggle label="I'd like a duo mission" description="You'll get one half of a duo if possible."
                  checked={draft.host_wants_duo} onChange={(v) => set("host_wants_duo", v)} />
              )}
              <Toggle label="New mission when caught" description="A caught player gets a fresh mission, if they have slots left."
                checked={draft.reassign_on_discovery} onChange={(v) => set("reassign_on_discovery", v)} />
            </>
          ) : (
            <>
              <Stepper label="Round length" value={draft.round_minutes} min={1} max={60} suffix="m"
                onChange={(v) => set("round_minutes", v)} />
              <Toggle label="Drinking rules" description="Round results tell who drinks or hands out sips."
                checked={draft.drinks_enabled} onChange={(v) => set("drinks_enabled", v)} />
            </>
          )}
          <Toggle label="Test mode" description="Start with 2 players, no waiting time, whole mission pool."
            checked={draft.test_mode} onChange={(v) => set("test_mode", v)} />
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold">Time limit</p>
          <div className="flex flex-wrap gap-2">
            {DURATIONS.map((d) => (
              <button key={String(d)} type="button" className={chip(draft.duration_minutes === d)} onClick={() => set("duration_minutes", d)}>
                {d === null ? "None" : d < 60 ? `${d} min` : `${d / 60} h${d % 60 ? ` ${d % 60}m` : ""}`}
              </button>
            ))}
          </div>
        </div>

        {draft.mode === "party" && (
          <>
            <div>
              <p className="mb-2 text-sm font-semibold">Mission categories</p>
              <div className="flex flex-wrap gap-2">
                {ALL_CATEGORIES.map((c) => (
                  <button key={c} type="button" className={chip(draft.categories.includes(c))} onClick={() => toggleCategory(c)}
                    aria-pressed={draft.categories.includes(c)}>
                    {CATEGORY_LABEL[c]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 text-sm font-semibold">Difficulty</p>
              <p className="mb-2 text-sm text-fog">
                {draft.test_mode ? "Ignored in test mode: the whole pool is used." : "Limit missions to one difficulty."}
              </p>
              <div className={cn("flex flex-wrap gap-2", draft.test_mode && "opacity-50")}>
                {([null, "easy", "medium", "hard"] as (Difficulty | null)[]).map((d) => (
                  <button key={String(d)} type="button" disabled={draft.test_mode} className={chip(draft.difficulty_filter === d)}
                    onClick={() => set("difficulty_filter", d)}>
                    {d === null ? "Any" : d[0].toUpperCase() + d.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <Button className="w-full" onClick={save} loading={saving}>Save settings</Button>
      </div>
    </Sheet>
  );
}
