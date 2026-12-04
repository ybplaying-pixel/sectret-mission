"use client";

import { Link2, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Shell } from "@/components/brand";
import { DifficultyBadge } from "@/components/game/shared";
import { Badge, Button, Sheet, Spinner, Toggle, useToast } from "@/components/ui";
import { cn } from "@/lib/cn";
import { call, ensureSession } from "@/lib/supabase";
import { ALL_CATEGORIES, CATEGORY_LABEL, type Category, type Difficulty } from "@/lib/types";

interface AdminMission {
  id?: string;
  title: string;
  description: string;
  difficulty: Difficulty;
  category: Category;
  mission_type: "solo" | "duo";
  xp_reward: number;
  is_active: boolean;
  is_quick: boolean;
  for_party: boolean;
  instructions: string | null;
  completion_criteria: string | null;
}
interface Pair { id: string; title: string; mission_a_id: string; mission_b_id: string; bonus_xp: number; is_active: boolean }

const EMPTY: AdminMission = {
  title: "", description: "", difficulty: "medium", category: "social", mission_type: "solo",
  xp_reward: 100, is_active: true, is_quick: false, for_party: true, instructions: "", completion_criteria: "",
};

export default function AdminPage() {
  const toast = useToast();
  const [data, setData] = useState<{ missions: AdminMission[]; pairs: Pair[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "solo" | "duo" | "quick" | "inactive">("all");
  const [edit, setEdit] = useState<AdminMission | null>(null);
  const [pairOpen, setPairOpen] = useState(false);
  const [pair, setPair] = useState({ title: "", a: "", b: "", bonus: 50 });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      await ensureSession();
      setData(await call("admin_list_missions"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load missions.");
    }
  }, []);
  useEffect(() => void load(), [load]);

  const list = useMemo(() => {
    if (!data) return [];
    return data.missions.filter((m) => {
      if (q && !`${m.title} ${m.description}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (filter === "solo") return m.mission_type === "solo" && m.is_active;
      if (filter === "duo") return m.mission_type === "duo";
      if (filter === "quick") return m.is_quick;
      if (filter === "inactive") return !m.is_active;
      return true;
    });
  }, [data, q, filter]);

  async function save() {
    if (!edit) return;
    setBusy(true);
    try {
      await call("admin_upsert_mission", { p: edit });
      toast(edit.id ? "Mission saved." : "Mission added.", "good");
      setEdit(null);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save.", "bad");
    } finally {
      setBusy(false);
    }
  }

  async function savePair() {
    setBusy(true);
    try {
      await call("admin_upsert_duo_pair", { p: { title: pair.title, mission_a_id: pair.a, mission_b_id: pair.b, bonus_xp: pair.bonus } });
      toast("Duo pair saved.", "good");
      setPairOpen(false);
      setPair({ title: "", a: "", b: "", bonus: 50 });
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save.", "bad");
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <Shell>
        <div className="mt-16 text-center">
          <p className="font-display text-xl font-semibold">Mission admin</p>
          <p className="mx-auto mt-2 max-w-sm text-fog">{error}</p>
          <p className="mx-auto mt-4 max-w-sm text-sm text-fog">Admins are set in the database: <code>update profiles set is_admin = true where id = '…';</code></p>
        </div>
      </Shell>
    );
  }
  if (!data) return <Shell><Spinner /></Shell>;

  const byId = new Map(data.missions.map((m) => [m.id, m]));
  const freeForPair = data.missions.filter((m) => m.is_active && !data.pairs.some((p) => p.mission_a_id === m.id || p.mission_b_id === m.id));
  const input = "w-full rounded-xl bg-ink/70 px-3 py-2.5 ring-1 ring-seam outline-none focus:ring-2 focus:ring-volt";

  return (
    <Shell wide>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Missions</h1>
          <p className="text-fog">{data.missions.filter((m) => m.is_active).length} active, {data.pairs.length} duo pairs</p>
        </div>
        <div className="flex gap-2">
          <Button size="md" variant="secondary" onClick={() => setPairOpen(true)}><Link2 className="size-4" aria-hidden /> Duo pair</Button>
          <Button size="md" onClick={() => setEdit({ ...EMPTY })}><Plus className="size-4" aria-hidden /> New mission</Button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <label className="relative min-w-56 flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fog" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search missions" aria-label="Search missions" className={cn(input, "pl-9")} />
        </label>
        {(["all", "solo", "duo", "quick", "inactive"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
            className={cn("rounded-full px-3 py-2 text-sm font-semibold ring-1", filter === f ? "bg-volt/15 ring-volt" : "bg-deck-2 text-fog ring-seam")}>
            {f === "all" ? "All" : f === "quick" ? "Quick rounds" : f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      <ul className="mt-5 grid gap-2">
        {list.map((m) => (
          <li key={m.id}>
            <button onClick={() => setEdit({ ...m })}
              className={cn("w-full rounded-2xl bg-deck/70 p-4 text-left ring-1 ring-seam hover:ring-volt/50", !m.is_active && "opacity-50")}>
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{m.title}</span>
                <DifficultyBadge d={m.difficulty} />
                <Badge>{CATEGORY_LABEL[m.category]}</Badge>
                {m.mission_type === "duo" && <Badge tone="amber">Duo</Badge>}
                {m.for_party && <Badge>Party</Badge>}
                {m.is_quick && <Badge tone="pulse">Quick</Badge>}
                {!m.is_active && <Badge tone="flare">Inactive</Badge>}
                <span className="ml-auto text-sm text-fog tabular-nums">{m.xp_reward} XP</span>
              </span>
              <span className="mt-1 block text-sm text-fog">{m.description}</span>
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="py-10 text-center text-fog">No missions match.</li>}
      </ul>

      {data.pairs.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-lg font-semibold">Duo pairs</h2>
          <ul className="mt-3 grid gap-2">
            {data.pairs.map((p) => (
              <li key={p.id} className="rounded-2xl bg-deck/70 p-4 ring-1 ring-seam">
                <p className="font-semibold">{p.title} <span className="text-sm font-normal text-fog">(+{p.bonus_xp} XP bonus)</span></p>
                <p className="text-sm text-fog">{byId.get(p.mission_a_id)?.title} + {byId.get(p.mission_b_id)?.title}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit mission" : "New mission"}>
        {edit && (
          <div className="space-y-4">
            <label className="block"><span className="mb-1 block text-sm font-semibold">Title</span>
              <input className={input} value={edit.title} maxLength={80} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
            <label className="block"><span className="mb-1 block text-sm font-semibold">Description</span>
              <textarea className={cn(input, "min-h-24")} value={edit.description} maxLength={400} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label><span className="mb-1 block text-sm font-semibold">Category</span>
                <select className={input} value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value as Category })}>
                  {ALL_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
                </select></label>
              <label><span className="mb-1 block text-sm font-semibold">Difficulty</span>
                <select className={input} value={edit.difficulty}
                  onChange={(e) => {
                    const d = e.target.value as Difficulty;
                    setEdit({ ...edit, difficulty: d, xp_reward: d === "easy" ? 50 : d === "medium" ? 100 : 150 });
                  }}>
                  <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
                </select></label>
            </div>
            <label className="block"><span className="mb-1 block text-sm font-semibold">XP reward</span>
              <input type="number" min={0} max={1000} className={input} value={edit.xp_reward}
                onChange={(e) => setEdit({ ...edit, xp_reward: Number(e.target.value) })} /></label>
            <label className="block"><span className="mb-1 block text-sm font-semibold">Extra instructions (optional)</span>
              <input className={input} value={edit.instructions ?? ""} onChange={(e) => setEdit({ ...edit, instructions: e.target.value })} /></label>
            <label className="block"><span className="mb-1 block text-sm font-semibold">Done when (optional)</span>
              <input className={input} value={edit.completion_criteria ?? ""} onChange={(e) => setEdit({ ...edit, completion_criteria: e.target.value })} /></label>
            <div className="divide-y divide-seam">
              <Toggle label="Active" description="Inactive missions are never handed out." checked={edit.is_active} onChange={(v) => setEdit({ ...edit, is_active: v })} />
              <Toggle label="Party mode" description="Fits a game that runs all evening." checked={edit.for_party} onChange={(v) => setEdit({ ...edit, for_party: v })} />
              <Toggle label="Quick rounds" description="Short enough for a 5 to 10 minute round." checked={edit.is_quick} onChange={(v) => setEdit({ ...edit, is_quick: v })} />
            </div>
            <div className="rounded-2xl bg-ink/60 p-4 ring-1 ring-seam">
              <p className="text-sm text-fog">Preview</p>
              <p className="mt-1 font-display text-xl font-bold">{edit.title || "Mission title"}</p>
              <p className="mt-1 text-text/90">{edit.description || "What the player has to do."}</p>
            </div>
            <Button className="w-full" onClick={save} loading={busy} disabled={edit.title.length < 2 || edit.description.length < 5}>
              {edit.id ? "Save mission" : "Add mission"}
            </Button>
          </div>
        )}
      </Sheet>

      <Sheet open={pairOpen} onClose={() => setPairOpen(false)} title="New duo pair">
        <p className="text-fog">Two linked missions. Players get one half each and never know who has the other until the reveal.</p>
        <div className="mt-4 space-y-4">
          <label className="block"><span className="mb-1 block text-sm font-semibold">Pair name</span>
            <input className={input} value={pair.title} onChange={(e) => setPair({ ...pair, title: e.target.value })} /></label>
          {(["a", "b"] as const).map((k) => (
            <label key={k} className="block"><span className="mb-1 block text-sm font-semibold">Mission {k.toUpperCase()}</span>
              <select className={input} value={pair[k]} onChange={(e) => setPair({ ...pair, [k]: e.target.value })}>
                <option value="">Choose a mission</option>
                {freeForPair.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
              </select></label>
          ))}
          <label className="block"><span className="mb-1 block text-sm font-semibold">Bonus XP when both complete</span>
            <input type="number" className={input} value={pair.bonus} onChange={(e) => setPair({ ...pair, bonus: Number(e.target.value) })} /></label>
          <Button className="w-full" onClick={savePair} loading={busy} disabled={!pair.title || !pair.a || !pair.b || pair.a === pair.b}>Save duo pair</Button>
        </div>
      </Sheet>
    </Shell>
  );
}
