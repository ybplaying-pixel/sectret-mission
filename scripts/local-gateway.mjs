// LOCAL DEVELOPMENT ONLY.
// A tiny stand-in for the Supabase API gateway so the app can run end-to-end
// without Docker:
//   /rest/v1/*  -> PostgREST (real RLS + RPC, same as Supabase)
//   /auth/v1/*  -> minimal anonymous sign-in (issues JWTs PostgREST accepts)
//   /realtime/* -> not available; the app falls back to polling automatically
// On a real Supabase project none of this is used.
import http from "node:http";
import pg from "pg";
import { SignJWT, jwtVerify } from "jose";

const PORT = Number(process.env.GATEWAY_PORT ?? 54321);
const PGRST = process.env.PGRST_URL ?? "http://127.0.0.1:3001";
const SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "super-secret-jwt-token-with-at-least-32-characters-long",
);
const pool = new pg.Pool({
  host: "127.0.0.1",
  port: Number(process.env.PGPORT ?? 54322),
  user: "postgres",
  database: process.env.LOCAL_DB ?? "secret_mission",
});

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
  "access-control-expose-headers": "content-range, content-profile",
};

async function issue(userId, createdAt) {
  const now = Math.floor(Date.now() / 1000);
  const access = await new SignJWT({
    sub: userId, role: "authenticated", aud: "authenticated", is_anonymous: true,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(SECRET);
  const user = {
    id: userId, aud: "authenticated", role: "authenticated", is_anonymous: true,
    app_metadata: { provider: "anonymous", providers: [] }, user_metadata: {},
    identities: [], created_at: createdAt, updated_at: createdAt,
  };
  return {
    access_token: access, token_type: "bearer", expires_in: 3600, expires_at: now + 3600,
    refresh_token: Buffer.from(userId).toString("base64url"), user,
  };
}

function send(res, status, body) {
  res.writeHead(status, { ...cors, "content-type": "application/json" });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

async function handleAuth(req, res, path, url) {
  if (req.method === "POST" && path === "/auth/v1/signup") {
    const r = await pool.query("insert into auth.users default values returning id, created_at");
    return send(res, 200, await issue(r.rows[0].id, r.rows[0].created_at));
  }
  if (req.method === "POST" && path === "/auth/v1/token" && url.searchParams.get("grant_type") === "refresh_token") {
    const body = JSON.parse((await readBody(req)).toString() || "{}");
    const id = Buffer.from(String(body.refresh_token ?? ""), "base64url").toString();
    const r = await pool.query("select id, created_at from auth.users where id::text = $1", [id]);
    if (!r.rows[0]) return send(res, 400, { error: "invalid_grant", error_description: "Invalid Refresh Token" });
    return send(res, 200, await issue(r.rows[0].id, r.rows[0].created_at));
  }
  if (req.method === "GET" && path === "/auth/v1/user") {
    try {
      const token = (req.headers.authorization ?? "").replace(/^Bearer /i, "");
      const { payload } = await jwtVerify(token, SECRET);
      const r = await pool.query("select id, created_at from auth.users where id = $1", [payload.sub]);
      if (!r.rows[0]) return send(res, 401, { message: "user not found" });
      return send(res, 200, (await issue(r.rows[0].id, r.rows[0].created_at)).user);
    } catch {
      return send(res, 401, { message: "invalid token" });
    }
  }
  if (req.method === "POST" && path === "/auth/v1/logout") return send(res, 204);
  return send(res, 404, { message: "not supported by local gateway" });
}

function proxyRest(req, res, path, url) {
  const target = new URL(PGRST + path.replace(/^\/rest\/v1/, "") + url.search);
  const headers = { ...req.headers };
  delete headers.host;
  const p = http.request(target, { method: req.method, headers }, (up) => {
    res.writeHead(up.statusCode ?? 502, { ...up.headers, ...cors });
    up.pipe(res);
  });
  p.on("error", (e) => send(res, 502, { message: `PostgREST unreachable: ${e.message}` }));
  req.pipe(p);
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname;
    if (req.method === "OPTIONS") {
      res.writeHead(204, cors);
      return res.end();
    }
    try {
      if (path.startsWith("/rest/v1")) return proxyRest(req, res, path, url);
      if (path.startsWith("/auth/v1")) return await handleAuth(req, res, path, url);
      return send(res, 404, { message: "not found" });
    } catch (e) {
      return send(res, 500, { message: String(e) });
    }
  })
  .listen(PORT, () => console.log(`local gateway on http://127.0.0.1:${PORT}`));
