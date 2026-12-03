"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { call, ensureSession, supabase } from "@/lib/supabase";
import { tr } from "@/lib/i18n";
import type { GameState } from "@/lib/types";

const REALTIME_DISABLED = process.env.NEXT_PUBLIC_DISABLE_REALTIME === "1";

/**
 * Personal, server-tailored game state.
 * - Subscribes to the game's change signal via Supabase Realtime and refetches.
 * - Falls back to fast polling whenever Realtime isn't connected.
 * - Sends a heartbeat (online indicator) and nudges the server when a timer expires.
 */
export function useGameState(gameId: string) {
  const [state, setState] = useState<GameState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const offset = useRef(0); // server time - client time (ms)
  const inflight = useRef(false);
  const queued = useRef(false);
  const lastSync = useRef(0);

  const refresh = useCallback(async () => {
    if (inflight.current) {
      queued.current = true;
      return;
    }
    inflight.current = true;
    try {
      const s = await call<GameState>("get_game_state", { p_game: gameId });
      offset.current = new Date(s.server_now).getTime() - Date.now();
      setState(s);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Could not load the game."));
    } finally {
      inflight.current = false;
      if (queued.current) {
        queued.current = false;
        void refresh();
      }
    }
  }, [gameId]);

  // initial load + realtime subscription
  useEffect(() => {
    let cancelled = false;
    let channel: ReturnType<ReturnType<typeof supabase>["channel"]> | null = null;
    (async () => {
      try {
        await ensureSession();
      } catch (e) {
        setError(e instanceof Error ? e.message : tr("Could not connect."));
        return;
      }
      if (cancelled) return;
      await refresh();
      if (REALTIME_DISABLED || cancelled) return;
      const sb = supabase();
      const { data } = await sb.auth.getSession();
      if (data.session) sb.realtime.setAuth(data.session.access_token);
      channel = sb
        .channel(`game-${gameId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "game_signals", filter: `game_id=eq.${gameId}` },
          () => void refresh(),
        )
        .subscribe((status) => setLive(status === "SUBSCRIBED"));
    })();
    return () => {
      cancelled = true;
      if (channel) void supabase().removeChannel(channel);
    };
  }, [gameId, refresh]);

  // polling: fast when realtime is down, slow safety net when it's up
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, live ? 15000 : 2500);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [live, refresh]);

  // heartbeat for the online indicator
  useEffect(() => {
    const beat = () => void call("heartbeat", { p_game: gameId }).catch(() => undefined);
    beat();
    const t = setInterval(beat, 20000);
    return () => clearInterval(t);
  }, [gameId]);

  // when a game or round timer runs out, ask the server to move things along
  useEffect(() => {
    if (!state || state.game.status !== "active") return;
    const deadlines = [state.game.ends_at, state.round?.ends_at].filter(Boolean) as string[];
    if (deadlines.length === 0) return;
    const t = setInterval(() => {
      const now = Date.now() + offset.current;
      const due = deadlines.some((d) => new Date(d).getTime() <= now);
      if (due && Date.now() - lastSync.current > 3000) {
        lastSync.current = Date.now();
        void call("sync_game", { p_game: gameId }).then(refresh).catch(() => undefined);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [state, gameId, refresh]);

  /** Current time on the server's clock. */
  const now = useCallback(() => Date.now() + offset.current, []);

  /** Run an action, then refresh. Throws a friendly error. */
  const act = useCallback(
    async <T,>(fn: string, args: Record<string, unknown>): Promise<T> => {
      const r = await call<T>(fn, args);
      await refresh();
      return r;
    },
    [refresh],
  );

  return { state, error, live, refresh, act, now };
}
