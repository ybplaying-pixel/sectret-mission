import { afterAll, describe, expect, it } from "vitest";
import {
  asUser, expectDenied, expectSmError, makeLobby, newUser, participantId, pool, q, rpc, state,
} from "./helpers";

afterAll(async () => {
  await pool.end();
});

const TEST = { test_mode: true };

describe("lobby", () => {
  it("creates a game with a code and the creator as host", async () => {
    const host = await newUser();
    const r = await rpc(host, "create_game", ["Anna", "Saturday night", "party"]);
    expect(r.code).toMatch(/^[A-Z2-9]{6}$/);
    const s = await state(host, r.game_id);
    expect(s.game.status).toBe("lobby");
    expect(s.me.is_host).toBe(true);
    expect(s.participants).toHaveLength(1);
  });

  it("joins by code, case-insensitive, and prevents duplicate participation", async () => {
    const lobby = await makeLobby(1);
    const u = await newUser();
    const first = await rpc(u, "join_game", [lobby.code.toLowerCase(), "Bram"]);
    expect(first.rejoined).toBe(false);
    const second = await rpc(u, "join_game", [lobby.code, "Bram"]);
    expect(second.rejoined).toBe(true);
    const rows = await q("select count(*)::int as n from game_participants where game_id = $1 and user_id = $2", [lobby.gameId, u]);
    expect(rows[0].n).toBe(1);
  });

  it("rejects unknown codes, taken names and empty names", async () => {
    const lobby = await makeLobby(2);
    const u = await newUser();
    await expectSmError(rpc(u, "join_game", ["ZZZZZZ", "X"]), "game_not_found");
    await expectSmError(rpc(u, "join_game", [lobby.code, "player 1"]), "name_taken");
    await expectSmError(rpc(u, "join_game", [lobby.code, "   "]), "invalid_name");
  });

  it("only the host can change settings, kick and start", async () => {
    const lobby = await makeLobby(3);
    const guest = lobby.players[1];
    await expectSmError(rpc(guest, "update_settings", [lobby.gameId, JSON.stringify({ title: "x" })]), "not_host");
    await expectSmError(rpc(guest, "start_game", [lobby.gameId]), "not_host");
    const victim = await participantId(lobby.gameId, lobby.players[2]);
    await expectSmError(rpc(guest, "kick_participant", [lobby.gameId, victim]), "not_host");
    await rpc(lobby.host, "kick_participant", [lobby.gameId, victim]);
    await expectSmError(rpc(lobby.players[2], "join_game", [lobby.code, "Back"]), "kicked");
  });

  it("validates settings server-side", async () => {
    const lobby = await makeLobby(1);
    await expectSmError(
      rpc(lobby.host, "update_settings", [lobby.gameId, JSON.stringify({ missions_per_player: 99 })]),
      "invalid_settings",
    );
    await expectSmError(
      rpc(lobby.host, "update_settings", [lobby.gameId, JSON.stringify({ categories: [] })]),
      "no_categories",
    );
  });

  it("enforces the minimum number of players", async () => {
    const lobby = await makeLobby(2);
    await expectSmError(rpc(lobby.host, "start_game", [lobby.gameId]), "not_enough_players");
    await rpc(lobby.host, "update_settings", [lobby.gameId, JSON.stringify(TEST)]);
    await rpc(lobby.host, "start_game", [lobby.gameId]); // test mode allows 2
  });

  it("transfers host when the host leaves the lobby", async () => {
    const lobby = await makeLobby(3);
    await rpc(lobby.host, "leave_game", [lobby.gameId]);
    const s = await state(lobby.players[1], lobby.gameId);
    expect(s.me.is_host).toBe(true);
  });

  it("does not allow joining once the game has started", async () => {
    const lobby = await makeLobby(3, { settings: TEST });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const u = await newUser();
    await expectSmError(rpc(u, "join_game", [lobby.code, "Late"]), "game_already_started");
  });
});

describe("mission assignment", () => {
  it("gives every player exactly one unique active mission", async () => {
    const lobby = await makeLobby(6, { settings: { ...TEST, duo_enabled: false } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const rows = await q(
      "select participant_id, mission_id from mission_assignments where game_id = $1 and status = 'active'",
      [lobby.gameId],
    );
    expect(rows).toHaveLength(6);
    expect(new Set(rows.map((r) => r.participant_id)).size).toBe(6);
    expect(new Set(rows.map((r) => r.mission_id)).size).toBe(6);
  });

  it("assigns duo missions as complete pairs to two different players", async () => {
    for (let i = 0; i < 5; i++) {
      const lobby = await makeLobby(5, { settings: { ...TEST, duo_enabled: true } });
      await rpc(lobby.host, "start_game", [lobby.gameId]);
      const links = await q("select * from game_duo_links where game_id = $1", [lobby.gameId]);
      expect(links.length).toBe(1);
      for (const l of links) {
        expect(l.participant_a_id).not.toBe(l.participant_b_id);
        const halves = await q(
          `select a.participant_id, a.mission_id, p.mission_a_id, p.mission_b_id
             from mission_assignments a join game_duo_links l on l.id = a.duo_link_id
             join duo_mission_pairs p on p.id = l.pair_id where l.id = $1`,
          [l.id],
        );
        expect(halves).toHaveLength(2);
        const missions = halves.map((h) => h.mission_id).sort();
        expect(missions).toEqual([halves[0].mission_a_id, halves[0].mission_b_id].sort());
      }
    }
  });

  it("never assigns duo missions in small groups (partners would be obvious)", async () => {
    const lobby = await makeLobby(3, { settings: { ...TEST, duo_enabled: true } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const links = await q("select * from game_duo_links where game_id = $1", [lobby.gameId]);
    expect(links).toHaveLength(0);
  });

  it("gives the host a duo role when requested", async () => {
    const lobby = await makeLobby(4, { settings: { ...TEST, duo_enabled: true, host_wants_duo: true } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const hostP = await participantId(lobby.gameId, lobby.host);
    const r = await q("select duo_link_id from mission_assignments where participant_id = $1", [hostP]);
    expect(r[0].duo_link_id).not.toBeNull();
  });

  it("serialises concurrent start attempts", async () => {
    const lobby = await makeLobby(4, { settings: TEST });
    const results = await Promise.allSettled([
      rpc(lobby.host, "start_game", [lobby.gameId]),
      rpc(lobby.host, "start_game", [lobby.gameId]),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rows = await q("select count(*)::int as n from mission_assignments where game_id = $1", [lobby.gameId]);
    expect(rows[0].n).toBe(4);
  });
});

describe("secrecy", () => {
  it("players cannot read other players' missions, duo links or hidden columns", async () => {
    const lobby = await makeLobby(5, { settings: { ...TEST, duo_enabled: true } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const spy = lobby.players[1];
    const spyP = await participantId(lobby.gameId, spy);

    const assignments = await asUser(spy, "select id, participant_id, mission_id from mission_assignments");
    expect(assignments.every((a) => a.participant_id === spyP)).toBe(true);
    expect(assignments).toHaveLength(1);

    const missions = await asUser(spy, "select id from missions");
    expect(missions).toHaveLength(1);
    expect(missions[0].id).toBe(assignments[0].mission_id);

    await expectDenied(asUser(spy, "select duo_link_id from mission_assignments"));
    await expectDenied(asUser(spy, "select mission_type from missions"));
    await expectDenied(asUser(spy, "select * from game_duo_links"));
    await expectDenied(asUser(spy, "select * from duo_mission_pairs"));
    await expectDenied(asUser(spy, "select xp from game_participants"));
    await expectDenied(asUser(spy, "select * from round_roles"));

    // the tailored state contains only the caller's mission
    const s = await state(spy, lobby.gameId);
    const json = JSON.stringify(s);
    const others = await q(
      `select m.title from mission_assignments a join missions m on m.id = a.mission_id
        where a.game_id = $1 and a.participant_id <> $2`,
      [lobby.gameId, spyP],
    );
    // (both halves of some duo pairs share a title, so the caller's own title may repeat)
    const own = s.my_mission?.title;
    for (const o of others) if (o.title !== own) expect(json).not.toContain(o.title);
    await expectDenied(asUser(spy, "select twist from mission_assignments"));
    await expectDenied(asUser(spy, "select fooled from accusations"));
    expect(s.participants.filter((p: any) => !p.is_me).every((p: any) => p.xp === null)).toBe(true);
  });

  it("players cannot write tables directly or call internal functions", async () => {
    const lobby = await makeLobby(3, { settings: TEST });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const u = lobby.players[1];
    const p = await participantId(lobby.gameId, u);
    await expectDenied(asUser(u, "update game_participants set accusations_left = 2 where id = $1", [p]));
    await expectDenied(asUser(u, "insert into xp_transactions (game_id, participant_id, amount, reason, ref_id) values ($1, $2, 999, 'mission_completed', gen_random_uuid())", [lobby.gameId, p]));
    await expectDenied(asUser(u, "update mission_assignments set status = 'completed'"));
    await expectDenied(asUser(u, "delete from accusations"));
    await expectDenied(asUser(u, "select public._award($1, $2, 999, 'mission_completed', gen_random_uuid())", [lobby.gameId, p]));
    await expectDenied(asUser(u, "select public._assign($1, $2, gen_random_uuid(), 'start')", [lobby.gameId, p]));
    await expectDenied(asUser(u, "update profiles set is_admin = true"));
    await expectDenied(asUser(u, "select public._unaward($1, $2, 1, 'trap_reversal', gen_random_uuid())", [lobby.gameId, p]));
    await expectDenied(asUser(u, "select public._suspect_mission()"));
  });

  it("anonymous (signed-out) requests get nothing", async () => {
    const lobby = await makeLobby(3, { settings: TEST });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    await expectDenied(asUser(null, "select * from games"));
    await expectDenied(asUser(null, "select * from mission_assignments"));
    await expectDenied(asUser(null, "select public.get_game_state($1)", [lobby.gameId]));
  });

  it("outsiders cannot read a game's state or its rows", async () => {
    const lobby = await makeLobby(3, { settings: TEST });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const outsider = await newUser();
    await expectSmError(state(outsider, lobby.gameId), "not_a_member");
    expect(await asUser(outsider, "select * from games where id = $1", [lobby.gameId])).toHaveLength(0);
    expect(await asUser(outsider, "select id from mission_assignments where game_id = $1", [lobby.gameId])).toHaveLength(0);
    await expectSmError(rpc(outsider, "get_wrapped", [lobby.gameId]), "not_a_member");
  });

  it("non-admins cannot manage missions", async () => {
    const u = await newUser();
    await rpc(u, "ensure_profile", ["Eve"]);
    await expectSmError(rpc(u, "admin_list_missions"), "not_admin");
    await expectSmError(rpc(u, "admin_upsert_mission", [JSON.stringify({ title: "x" })]), "not_admin");
  });
});

describe("missions & XP", () => {
  it("awards XP exactly once and hands out the next mission", async () => {
    const lobby = await makeLobby(3, { settings: { ...TEST, missions_per_player: 2, duo_enabled: false } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const s = await state(lobby.host, lobby.gameId);
    const first = s.my_mission.assignment_id;
    const r = await rpc(lobby.host, "complete_mission", [first]);
    expect(r.xp).toBe(s.my_mission.xp_reward);
    expect(r.next_assignment_id).toBeTruthy();
    await expectSmError(rpc(lobby.host, "complete_mission", [first]), "mission_not_active");

    const s2 = await state(lobby.host, lobby.gameId);
    expect(s2.me.xp).toBe(s.my_mission.xp_reward);
    expect(s2.my_mission.assignment_id).toBe(r.next_assignment_id);

    // second (last) slot: no third mission
    const r2 = await rpc(lobby.host, "complete_mission", [r.next_assignment_id]);
    expect(r2.next_assignment_id).toBeNull();
    const s3 = await state(lobby.host, lobby.gameId);
    expect(s3.my_mission).toBeNull();
    expect(s3.me.completed).toBe(2);
    const ledger = await q("select count(*)::int as n from xp_transactions x join game_participants p on p.id = x.participant_id where p.user_id = $1 and x.game_id = $2", [lobby.host, lobby.gameId]);
    expect(ledger[0].n).toBe(2);
  });

  it("blocks instant completion outside test mode", async () => {
    const lobby = await makeLobby(3, { settings: { duo_enabled: false } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const s = await state(lobby.host, lobby.gameId);
    await expectSmError(rpc(lobby.host, "complete_mission", [s.my_mission.assignment_id]), "too_soon");
  });

  it("does not let a player complete someone else's mission", async () => {
    const lobby = await makeLobby(3, { settings: TEST });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const s = await state(lobby.players[1], lobby.gameId);
    await expectSmError(rpc(lobby.host, "complete_mission", [s.my_mission.assignment_id]), "not_your_mission");
  });

  it("awards the duo bonus once both halves are complete, without revealing the partner", async () => {
    const lobby = await makeLobby(4, { settings: { ...TEST, duo_enabled: true } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const link = (await q("select * from game_duo_links where game_id = $1", [lobby.gameId]))[0];
    const users = await q("select id, user_id from game_participants where id in ($1, $2)", [link.participant_a_id, link.participant_b_id]);
    for (const u of users) {
      const s = await state(u.user_id, lobby.gameId);
      expect(JSON.stringify(s)).not.toMatch(/duo_link|duo_partner|participant_[ab]_id/);
      await rpc(u.user_id, "complete_mission", [s.my_mission.assignment_id]);
    }
    const bonus = await q("select count(*)::int as n from xp_transactions where reason = 'duo_bonus' and game_id = $1", [lobby.gameId]);
    expect(bonus[0].n).toBe(2);
  });
});

describe("accusations (party)", () => {
  async function started(n = 4) {
    const lobby = await makeLobby(n, { settings: { ...TEST, duo_enabled: false } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const pids = await Promise.all(lobby.players.map((u) => participantId(lobby.gameId, u)));
    return { ...lobby, pids };
  }

  it("correct accusation: reward, reveal to accuser only, new mission for the accused", async () => {
    const g = await started();
    const [accuser, accused, bystander] = g.players;
    const before = await state(accused, g.gameId);
    const { accusation_id } = await rpc(accuser, "accuse", [g.gameId, g.pids[1], "a guess"]);

    const accusedState = await state(accused, g.gameId);
    expect(accusedState.incoming_accusations).toHaveLength(1);

    await rpc(accused, "respond_accusation", [accusation_id, true]);

    const a = await state(accuser, g.gameId);
    expect(a.me.xp).toBe(75);
    expect(a.me.accusations_left).toBe(1);
    expect(a.my_accusations[0].status).toBe("correct");
    expect(a.my_accusations[0].revealed_mission.title).toBe(before.my_mission.title);

    const b = await state(accused, g.gameId);
    expect(b.me.discovered).toBe(1);
    expect(b.my_mission.assignment_id).not.toBe(before.my_mission.assignment_id); // reassigned

    const c = await state(bystander, g.gameId);
    expect(JSON.stringify(c)).not.toContain(before.my_mission.title);
  });

  it("accusations need a written guess that only accuser and accused see before the end", async () => {
    const g = await started();
    const [accuser, accused, bystander] = g.players;
    await expectSmError(rpc(accuser, "accuse", [g.gameId, g.pids[1]]), "invalid_guess");
    await expectSmError(rpc(accuser, "accuse", [g.gameId, g.pids[1], "   "]), "invalid_guess");
    await expectSmError(rpc(accuser, "accuse", [g.gameId, g.pids[1], "x".repeat(201)]), "invalid_guess");
    // a rejected guess costs no attempt
    expect((await state(accuser, g.gameId)).me.accusations_left).toBe(2);

    const guess = "You have to get someone to sing";
    const { accusation_id } = await rpc(accuser, "accuse", [g.gameId, g.pids[1], `  ${guess} `]);
    const b = await state(accused, g.gameId);
    expect(b.incoming_accusations[0].guess).toBe(guess);
    const a = await state(accuser, g.gameId);
    expect(a.my_accusations[0].guess).toBe(guess);
    expect(JSON.stringify(await state(bystander, g.gameId))).not.toContain(guess);
    // row-level security: the bystander can't read the accusation row at all
    expect(await asUser(bystander, "select guess from public.accusations where id = $1", [accusation_id])).toHaveLength(0);

    await rpc(accused, "respond_accusation", [accusation_id, false]);
    await rpc(g.host, "end_game", [g.gameId]);
    const w = await rpc(bystander, "get_wrapped", [g.gameId]);
    expect(w.accusations[0].guess).toBe(guess);
  });

  it("incorrect accusation: no XP, attempt consumed, mission stays secret", async () => {
    const g = await started();
    const before = await state(g.players[1], g.gameId);
    const { accusation_id } = await rpc(g.players[0], "accuse", [g.gameId, g.pids[1], "a guess"]);
    await rpc(g.players[1], "respond_accusation", [accusation_id, false]);
    const a = await state(g.players[0], g.gameId);
    expect(a.me.xp).toBe(0);
    expect(a.me.accusations_left).toBe(1);
    expect(a.my_accusations[0].revealed_mission).toBeNull();
    expect(JSON.stringify(a)).not.toContain(before.my_mission.title);
    const b = await state(g.players[1], g.gameId);
    expect(b.my_mission.assignment_id).toBe(before.my_mission.assignment_id);
  });

  it("enforces limits: no self-accusation, one pending at a time, two per game", async () => {
    const g = await started();
    const me = g.players[0];
    await expectSmError(rpc(me, "accuse", [g.gameId, g.pids[0], "a guess"]), "cannot_accuse_self");
    const a1 = await rpc(me, "accuse", [g.gameId, g.pids[1], "a guess"]);
    await expectSmError(rpc(me, "accuse", [g.gameId, g.pids[2], "a guess"]), "accusation_pending");
    await rpc(g.players[1], "respond_accusation", [a1.accusation_id, false]);
    const a2 = await rpc(me, "accuse", [g.gameId, g.pids[2], "a guess"]);
    await rpc(g.players[2], "respond_accusation", [a2.accusation_id, false]);
    await expectSmError(rpc(me, "accuse", [g.gameId, g.pids[3], "a guess"]), "no_accusations_left");
  });

  it("only the accused can respond, and only once", async () => {
    const g = await started();
    const { accusation_id } = await rpc(g.players[0], "accuse", [g.gameId, g.pids[1], "a guess"]);
    await expectSmError(rpc(g.players[0], "respond_accusation", [accusation_id, true]), "not_your_accusation");
    await expectSmError(rpc(g.players[2], "respond_accusation", [accusation_id, true]), "not_your_accusation");
    await rpc(g.players[1], "respond_accusation", [accusation_id, true]);
    await expectSmError(rpc(g.players[1], "respond_accusation", [accusation_id, true]), "accusation_closed");
  });

  it("concurrent confirmations reward exactly once", async () => {
    const g = await started();
    const { accusation_id } = await rpc(g.players[0], "accuse", [g.gameId, g.pids[1], "a guess"]);
    const results = await Promise.allSettled([
      rpc(g.players[1], "respond_accusation", [accusation_id, true]),
      rpc(g.players[1], "respond_accusation", [accusation_id, true]),
      rpc(g.players[1], "respond_accusation", [accusation_id, false]),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const xp = await q("select coalesce(sum(amount),0)::int as n from xp_transactions where participant_id = $1", [g.pids[0]]);
    expect([0, 75]).toContain(xp[0].n);
  });

  it("simultaneous accusations from several players are all handled safely", async () => {
    const g = await started(5);
    const results = await Promise.allSettled(
      [0, 2, 3, 4].map((i) => rpc(g.players[i], "accuse", [g.gameId, g.pids[1], "a guess"])),
    );
    expect(results.every((r) => r.status === "fulfilled")).toBe(true);
    const incoming = (await state(g.players[1], g.gameId)).incoming_accusations;
    expect(incoming).toHaveLength(4);
    // accused admits to the first; the rest are honest "no" (mission already discovered and replaced)
    await rpc(g.players[1], "respond_accusation", [incoming[0].id, true]);
    for (const acc of incoming.slice(1)) await rpc(g.players[1], "respond_accusation", [acc.id, false]);
    const rewards = await q("select count(*)::int as n from xp_transactions where game_id = $1 and reason = 'accusation_correct'", [g.gameId]);
    expect(rewards[0].n).toBe(1);
  });

  it("an accuser can withdraw a pending accusation and gets the attempt back", async () => {
    const g = await started();
    const { accusation_id } = await rpc(g.players[0], "accuse", [g.gameId, g.pids[1], "a guess"]);
    await rpc(g.players[0], "cancel_accusation", [accusation_id]);
    const s = await state(g.players[0], g.gameId);
    expect(s.me.accusations_left).toBe(2);
  });
});

describe("game ending & wrapped", () => {
  it("ends cleanly: freezes play, expires pending accusations, awards achievements", async () => {
    const lobby = await makeLobby(4, { settings: { ...TEST, duo_enabled: true } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const pids = await Promise.all(lobby.players.map((u) => participantId(lobby.gameId, u)));
    await expectSmError(rpc(lobby.host, "get_wrapped", [lobby.gameId]), "game_not_ended");

    const s1 = await state(lobby.players[1], lobby.gameId);
    await rpc(lobby.players[1], "complete_mission", [s1.my_mission.assignment_id]);
    const acc = await rpc(lobby.players[2], "accuse", [lobby.gameId, pids[3], "a guess"]);
    const pending = await rpc(lobby.players[0], "accuse", [lobby.gameId, pids[2], "a guess"]);
    await rpc(lobby.players[3], "respond_accusation", [acc.accusation_id, true]);

    await expectSmError(rpc(lobby.players[1], "end_game", [lobby.gameId]), "not_host");
    await rpc(lobby.host, "end_game", [lobby.gameId]);

    const p = await q("select status from accusations where id = $1", [pending.accusation_id]);
    expect(p[0].status).toBe("expired");
    await expectSmError(rpc(lobby.players[1], "accuse", [lobby.gameId, pids[0]]), "game_not_active");
    const s2 = await state(lobby.players[2], lobby.gameId);
    expect(s2.my_mission).toBeNull();

    const w = await rpc(lobby.players[1], "get_wrapped", [lobby.gameId]);
    expect(w.players).toHaveLength(4);
    expect(w.totals.missions_completed).toBe(1);
    expect(w.totals.missions_discovered).toBe(1);
    expect(w.accusations).toHaveLength(1);
    expect(w.duos).toHaveLength(1);
    const totalXp = w.players.reduce((n: number, pl: any) => n + pl.xp, 0);
    expect(w.totals.xp).toBe(totalXp);
    const codes = w.players.flatMap((pl: any) => pl.achievements.map((a: any) => a.code));
    expect(codes).toContain("mastermind");
    expect(codes).toContain("sharp_eye");
    expect(codes).toContain("mission_impossible");

    // after the end, everyone may see all missions (the reveal)
    const all = await asUser(lobby.players[1], "select id from mission_assignments where game_id = $1", [lobby.gameId]);
    expect(all.length).toBeGreaterThanOrEqual(4);
  });

  it("ends automatically when the configured duration has passed", async () => {
    const lobby = await makeLobby(3, { settings: { ...TEST, duration_minutes: 5 } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    await q("update games set ends_at = now() - interval '1 second' where id = $1", [lobby.gameId]);
    await rpc(lobby.players[2], "sync_game", [lobby.gameId]);
    const s = await state(lobby.players[2], lobby.gameId);
    expect(s.game.status).toBe("ended");
  });

  it("increments lifetime stats on the profile", async () => {
    const lobby = await makeLobby(3, { settings: TEST });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const s = await state(lobby.host, lobby.gameId);
    await rpc(lobby.host, "complete_mission", [s.my_mission.assignment_id]);
    await rpc(lobby.host, "end_game", [lobby.gameId]);
    const prof = await rpc(lobby.host, "get_my_profile");
    expect(prof.games_played).toBe(1);
    expect(prof.lifetime_xp).toBe(s.my_mission.xp_reward);
  });
});

describe("quick-round mode (small groups)", () => {
  async function quickGame(n = 4) {
    const lobby = await makeLobby(n, { mode: "quick", settings: { ...TEST, round_minutes: 5 } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const pids = await Promise.all(lobby.players.map((u) => participantId(lobby.gameId, u)));
    return { ...lobby, pids };
  }

  async function roles(gameId: string) {
    return q(
      `select rr.*, gp.user_id from round_roles rr join game_rounds r on r.id = rr.round_id
         join game_participants gp on gp.id = rr.participant_id
        where r.game_id = $1 and r.status = 'active'`,
      [gameId],
    );
  }

  it("starts round 1 with secret roles visible only to their owner", async () => {
    const g = await quickGame();
    const rs = await roles(g.gameId);
    expect(rs).toHaveLength(4);
    expect(rs.filter((r) => r.role === "holder").length).toBeLessThanOrEqual(1);
    for (const r of rs) {
      const visible = await asUser(r.user_id, "select participant_id, role from round_roles");
      expect(visible).toHaveLength(1);
      expect(visible[0].participant_id).toBe(r.participant_id);
      const s = await state(r.user_id, g.gameId);
      expect(s.round.my_role).toBe(r.role);
      if (r.role !== "holder") expect(s.round.offers).toBeNull();
    }
  });

  it("plays a round: holder picks & completes, votes resolve with XP and outcome", async () => {
    // retry until a round with a holder appears (80% chance per round)
    const g = await quickGame();
    let rs = await roles(g.gameId);
    for (let i = 0; i < 10 && !rs.some((r) => r.role === "holder"); i++) {
      await rpc(g.host, "next_round", [g.gameId]);
      rs = await roles(g.gameId);
    }
    const holder = rs.find((r) => r.role === "holder");
    expect(holder).toBeTruthy();
    const others = rs.filter((r) => r.role !== "holder");

    const hs = await state(holder.user_id, g.gameId);
    expect(hs.round.offers.length).toBeGreaterThanOrEqual(1);
    await expectSmError(rpc(others[0].user_id, "choose_round_mission", [hs.round.id, hs.round.offers[0].id]), "not_holder");
    await rpc(holder.user_id, "choose_round_mission", [hs.round.id, hs.round.offers[0].id]);
    await expectSmError(rpc(holder.user_id, "choose_round_mission", [hs.round.id, hs.round.offers[0].id]), "already_chosen");
    const hs2 = await state(holder.user_id, g.gameId);
    await rpc(holder.user_id, "complete_mission", [hs2.my_mission.assignment_id]);

    // every accusation needs a written guess
    await expectSmError(rpc(others[0].user_id, "accuse", [g.gameId, holder.participant_id]), "invalid_guess");
    // one right guess on the agent, one on an innocent player
    const right = await rpc(others[0].user_id, "accuse", [g.gameId, holder.participant_id, "your mission"]);
    await expectSmError(rpc(others[0].user_id, "accuse", [g.gameId, holder.participant_id, "again"]), "already_voted");
    const wrong = await rpc(others[1].user_id, "accuse", [g.gameId, others[2].participant_id, "you are the agent"]);

    // the accused sees the guess right away and has to answer it
    const hs3 = await state(holder.user_id, g.gameId);
    expect(hs3.incoming_accusations).toHaveLength(1);
    expect(hs3.incoming_accusations[0].guess).toBe("your mission");
    // an innocent player can't confirm a guess: they have no mission
    await expectSmError(rpc(others[2].user_id, "respond_accusation", [wrong.accusation_id, true]), "no_active_mission");
    await rpc(others[2].user_id, "respond_accusation", [wrong.accusation_id, false]);
    await rpc(holder.user_id, "respond_accusation", [right.accusation_id, true]);
    await expectSmError(rpc(holder.user_id, "respond_accusation", [right.accusation_id, true]), "accusation_closed");
    const voter = await state(others[0].user_id, g.gameId);
    expect(voter.round.my_accusation.status).toBe("correct");

    const voterBefore = (await state(others[0].user_id, g.gameId)).me.xp;
    await rpc(g.host, "next_round", [g.gameId]);
    const after = await state(others[0].user_id, g.gameId);
    expect(after.last_round.outcome.caught).toBe(true);
    expect(after.last_round.outcome.holder.id).toBe(holder.participant_id);
    expect(after.me.xp - voterBefore).toBe(75);
    expect(after.round.number).toBeGreaterThan(hs.round.number);
    const holderAfter = await state(holder.user_id, g.gameId);
    expect(holderAfter.me.xp).toBe(hs.me.xp); // caught: no mission XP

    // after resolution everyone can see the old round's roles
    const visible = await asUser(others[1].user_id, "select role from round_roles where round_id = $1", [hs.round.id]);
    expect(visible).toHaveLength(4);
  });

  it("a wrong or unanswered guess on the agent does not catch them", async () => {
    const g = await quickGame(3);
    let rs = await roles(g.gameId);
    for (let i = 0; i < 10 && !rs.some((r) => r.role === "holder"); i++) {
      await rpc(g.host, "next_round", [g.gameId]);
      rs = await roles(g.gameId);
    }
    const holder = rs.find((r) => r.role === "holder");
    const [a, b] = rs.filter((r) => r.role !== "holder");
    const hs = await state(holder.user_id, g.gameId);
    await rpc(holder.user_id, "choose_round_mission", [hs.round.id, hs.round.offers[0].id]);
    const denied = await rpc(a.user_id, "accuse", [g.gameId, holder.participant_id, "something else"]);
    await rpc(holder.user_id, "respond_accusation", [denied.accusation_id, false]);
    await rpc(b.user_id, "accuse", [g.gameId, holder.participant_id, "never answered"]);
    await rpc(g.host, "next_round", [g.gameId]);
    const s = await state(a.user_id, g.gameId);
    expect(s.last_round.outcome.caught).toBe(false);
    expect(JSON.stringify(s.last_round.outcome.lines)).toContain("never answered");
  });

  it("an uncaught holder scores the mission XP", async () => {
    const g = await quickGame(3);
    let rs = await roles(g.gameId);
    for (let i = 0; i < 10 && !rs.some((r) => r.role === "holder"); i++) {
      await rpc(g.host, "next_round", [g.gameId]);
      rs = await roles(g.gameId);
    }
    const holder = rs.find((r) => r.role === "holder");
    const hs = await state(holder.user_id, g.gameId);
    await rpc(holder.user_id, "choose_round_mission", [hs.round.id, hs.round.offers[0].id]);
    const hs2 = await state(holder.user_id, g.gameId);
    await rpc(holder.user_id, "complete_mission", [hs2.my_mission.assignment_id]);
    // round expires on its own; any member's sync resolves it
    await q("update game_rounds set ends_at = now() - interval '1 second' where id = $1", [hs.round.id]);
    const other = rs.find((r) => r.role !== "holder");
    await rpc(other.user_id, "sync_game", [g.gameId]);
    const s = await state(holder.user_id, g.gameId);
    expect(s.me.xp - hs.me.xp).toBe(hs.round.offers[0].xp_reward);
    expect(s.last_round.outcome.completed).toBe(true);
    expect(s.last_round.outcome.caught).toBe(false);
  });

  it("ending a quick game resolves the open round and produces a wrapped", async () => {
    const g = await quickGame(3);
    await rpc(g.host, "end_game", [g.gameId]);
    const w = await rpc(g.players[1], "get_wrapped", [g.gameId]);
    expect(w.rounds.length).toBe(1);
    expect(w.game.mode).toBe("quick");
  });
});

describe("mission pools and traps (party)", () => {
  async function party(n: number, settings: Record<string, unknown> = {}) {
    const lobby = await makeLobby(n, { settings: { ...TEST, duo_enabled: false, ...settings } });
    await rpc(lobby.host, "start_game", [lobby.gameId]);
    const pids = await Promise.all(lobby.players.map((u) => participantId(lobby.gameId, u)));
    return { ...lobby, pids };
  }
  async function assignmentOf(pid: string) {
    return (await q("select * from mission_assignments where participant_id = $1 and status = 'active'", [pid]))[0];
  }

  it("party mode only hands out party missions", async () => {
    const g = await party(8);
    const bad = await q(
      `select m.title from mission_assignments a join missions m on m.id = a.mission_id
        where a.game_id = $1 and a.twist is distinct from 'suspect' and not m.for_party`, [g.gameId]);
    expect(bad).toEqual([]);
  });

  it("never sets traps with fewer than 5 players", async () => {
    for (let i = 0; i < 6; i++) {
      const g = await party(4);
      expect(await q("select id from mission_assignments where game_id = $1 and twist is not null", [g.gameId])).toEqual([]);
    }
  });

  it("at most one bait and one suspect per game", async () => {
    for (let i = 0; i < 6; i++) {
      const g = await party(6);
      const r = await q("select twist, count(*)::int as n from mission_assignments where game_id = $1 and twist is not null group by twist", [g.gameId]);
      for (const row of r) expect(row.n).toBe(1);
    }
  });

  it("bait: scores when caught; the accuser's XP is taken back at the end", async () => {
    const g = await party(5);
    const [accuser, bait] = [g.players[0], g.players[1]];
    await q("update mission_assignments set twist = null where game_id = $1", [g.gameId]);
    const a = await assignmentOf(g.pids[1]);
    await q("update mission_assignments set twist = 'bait' where id = $1", [a.id]);

    // the bait can't simply tick it off, and sees it is a bait mission
    const bs = await state(bait, g.gameId);
    expect(bs.my_mission.twist).toBe("bait");
    await expectSmError(rpc(bait, "complete_mission", [a.id]), "trap_mission");
    // others can't see the twist
    expect(JSON.stringify(await state(accuser, g.gameId))).not.toContain("bait");

    const { accusation_id } = await rpc(accuser, "accuse", [g.gameId, g.pids[1], "the cover mission"]);
    await rpc(bait, "respond_accusation", [accusation_id, true]);

    const as = await state(accuser, g.gameId);
    expect(as.my_accusations[0].status).toBe("correct");
    expect(as.me.xp).toBe(75); // looks like a real catch for now
    const after = await state(bait, g.gameId);
    expect(after.me.xp).toBe(150);
    expect(after.my_mission?.twist ?? null).toBeNull(); // a fresh, normal mission

    await rpc(g.host, "end_game", [g.gameId]);
    const w = await rpc(accuser, "get_wrapped", [g.gameId]);
    expect(w.players.find((p: any) => p.name === "Host").xp).toBe(0);
    expect(w.accusations[0].fooled).toBe(true);
    expect(w.players.find((p: any) => p.name === "Player 1").missions[0].twist).toBe("bait");
  });

  it("bait: a wrong guess is just a wrong guess", async () => {
    const g = await party(5);
    await q("update mission_assignments set twist = null where game_id = $1", [g.gameId]);
    const a = await assignmentOf(g.pids[1]);
    await q("update mission_assignments set twist = 'bait' where id = $1", [a.id]);
    const { accusation_id } = await rpc(g.players[0], "accuse", [g.gameId, g.pids[1], "something else"]);
    await rpc(g.players[1], "respond_accusation", [accusation_id, false]);
    expect((await state(g.players[1], g.gameId)).me.xp).toBe(0);
    expect((await assignmentOf(g.pids[1])).id).toBe(a.id);
  });

  it("suspect: scores on any accusation, whatever they answer", async () => {
    const g = await party(5);
    // start_game may already have made someone the suspect; otherwise make player 2 it
    const existing = await q(
      "select participant_id from mission_assignments where game_id = $1 and mission_id = public._suspect_mission()", [g.gameId]);
    await q("update mission_assignments set twist = null where game_id = $1", [g.gameId]);
    const sp = existing[0]?.participant_id ?? g.pids[2];
    const si = g.pids.indexOf(sp);
    const a = await assignmentOf(sp);
    await q("update mission_assignments set twist = 'suspect', mission_id = public._suspect_mission() where id = $1", [a.id]);
    const suspect = g.players[si];
    const accuser = g.players[si === 0 ? 1 : 0];
    const s = await state(suspect, g.gameId);
    expect(s.my_mission.twist).toBe("suspect");

    const { accusation_id } = await rpc(accuser, "accuse", [g.gameId, sp, "I think you're up to something"]);
    await rpc(suspect, "respond_accusation", [accusation_id, true]);
    const as = await state(accuser, g.gameId);
    expect(as.my_accusations[0].status).toBe("incorrect");
    expect(as.me.xp).toBe(0);
    expect((await state(suspect, g.gameId)).me.xp).toBe(150);
  });
});
