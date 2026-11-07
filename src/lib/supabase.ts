"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { friendlyError } from "./errors";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (see README).",
    );
  }
  client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "secret-mission-auth" },
    realtime: { params: { eventsPerSecond: 5 } },
  });
  return client;
}

let sessionPromise: Promise<string> | null = null;

/** Make sure this device has a persistent (anonymous) identity. Returns the user id. */
export function ensureSession(): Promise<string> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const sb = supabase();
      const { data } = await sb.auth.getSession();
      if (data.session?.user) return data.session.user.id;
      const { data: signed, error } = await sb.auth.signInAnonymously();
      if (error || !signed.user) {
        throw new Error(
          error?.message?.includes("Anonymous sign-ins are disabled")
            ? "Anonymous sign-ins are disabled in Supabase. Enable them under Authentication → Sign In / Providers."
            : "Could not connect. Check your internet connection and try again.",
        );
      }
      return signed.user.id;
    })().catch((e) => {
      sessionPromise = null;
      throw e;
    });
  }
  return sessionPromise;
}

export class GameError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/** Call a server function and turn server errors into friendly messages. */
export async function call<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  await ensureSession();
  const { data, error } = await supabase().rpc(fn, args);
  if (error) {
    const m = /SM:([a-z_]+)/.exec(error.message ?? "");
    const code = m?.[1] ?? "unknown";
    throw new GameError(code, friendlyError(code, error.message));
  }
  return data as T;
}
