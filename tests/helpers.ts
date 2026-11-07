import { Pool, type PoolClient } from "pg";

export const pool = new Pool({
  host: process.env.PGHOST ?? "127.0.0.1",
  port: Number(process.env.PGPORT ?? 54322),
  user: "postgres",
  database: process.env.LOCAL_DB ?? "secret_mission",
  max: 20,
});

/** Create an (anonymous) auth user, like Supabase's signInAnonymously. */
export async function newUser(): Promise<string> {
  const r = await pool.query("insert into auth.users default values returning id");
  return r.rows[0].id as string;
}

/** Run SQL exactly as a signed-in client would: role `authenticated`, JWT sub = uid. */
export async function asUser<T = any>(uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  const client: PoolClient = await pool.connect();
  try {
    await client.query("begin");
    if (uid) {
      await client.query("set local role authenticated");
      await client.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: uid, role: "authenticated" }),
      ]);
    } else {
      await client.query("set local role anon");
    }
    const r = await client.query(sql, params);
    await client.query("commit");
    return r.rows as T[];
  } catch (e) {
    await client.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}

/** Call an RPC as a user and return its single value. */
export async function rpc<T = any>(uid: string, fn: string, args: unknown[] = []): Promise<T> {
  const placeholders = args.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await asUser(uid, `select public.${fn}(${placeholders}) as v`, args);
  return rows[0]?.v as T;
}

export async function expectSmError(p: Promise<unknown>, code: string) {
  try {
    await p;
  } catch (e: any) {
    if (String(e.message).includes(`SM:${code}`)) return;
    throw new Error(`expected SM:${code} but got: ${e.message}`);
  }
  throw new Error(`expected SM:${code} but call succeeded`);
}

export async function expectDenied(p: Promise<unknown>) {
  try {
    await p;
  } catch (e: any) {
    if (/permission denied|row-level security/i.test(String(e.message))) return;
    throw new Error(`expected permission error but got: ${e.message}`);
  }
  throw new Error("expected permission error but call succeeded");
}

/** Superuser helper for test setup / assertions. */
export async function q<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await pool.query(sql, params)).rows as T[];
}

export interface Lobby {
  gameId: string;
  code: string;
  host: string;
  players: string[]; // includes host at index 0
}

/** Create a lobby with n players (host included). */
export async function makeLobby(
  n: number,
  opts: { mode?: "party" | "quick"; settings?: Record<string, unknown> } = {},
): Promise<Lobby> {
  const host = await newUser();
  const created = await rpc(host, "create_game", ["Host", "Test game", opts.mode ?? "party"]);
  const players = [host];
  for (let i = 1; i < n; i++) {
    const u = await newUser();
    await rpc(u, "join_game", [created.code, `Player ${i}`]);
    players.push(u);
  }
  if (opts.settings) await rpc(host, "update_settings", [created.game_id, JSON.stringify(opts.settings)]);
  return { gameId: created.game_id, code: created.code, host, players };
}

export async function participantId(gameId: string, uid: string): Promise<string> {
  const r = await q("select id from game_participants where game_id = $1 and user_id = $2", [gameId, uid]);
  return r[0].id;
}

export async function state(uid: string, gameId: string) {
  return rpc(uid, "get_game_state", [gameId]);
}
