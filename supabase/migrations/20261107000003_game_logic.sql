-- Secret Mission: server-side game logic.
-- Every function that changes state locks the game row (SELECT ... FOR UPDATE),
-- which serialises concurrent actions inside one game and makes assignment,
-- accusation resolution and XP awards race-free.
-- Errors are raised as 'SM:<code>' so the client can show a friendly message.

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by clients)
-- ---------------------------------------------------------------------------
create or replace function public._err(p_code text) returns void
language plpgsql as $$
begin
  raise exception 'SM:%', p_code using errcode = 'P0001';
end $$;

create or replace function public._uid() returns uuid
language plpgsql stable as $$
declare v uuid := auth.uid();
begin
  if v is null then perform public._err('not_authenticated'); end if;
  return v;
end $$;

create or replace function public._bump(p_game uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.game_signals (game_id, version, updated_at)
  values (p_game, 1, now())
  on conflict (game_id) do update
    set version = public.game_signals.version + 1, updated_at = now();
$$;

create or replace function public._event(
  p_game uuid, p_participant uuid, p_visibility public.event_visibility,
  p_type text, p_payload jsonb default '{}'
) returns void
language sql security definer set search_path = public as $$
  insert into public.game_events (game_id, participant_id, visibility, type, payload)
  values (p_game, p_participant, p_visibility, p_type, coalesce(p_payload, '{}'));
$$;

create or replace function public._rate_limit(p_action text, p_max int, p_window interval)
returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._uid(); v_count int;
begin
  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;
  select count(*) into v_count from public.rate_limits
   where user_id = v_uid and action = p_action and created_at > now() - p_window;
  if v_count >= p_max then perform public._err('rate_limited'); end if;
  insert into public.rate_limits (user_id, action) values (v_uid, p_action);
  delete from public.rate_limits where created_at < now() - interval '1 day';
end $$;

create or replace function public._clean_name(p_name text) returns text
language plpgsql immutable as $$
declare v text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if char_length(v) < 1 or char_length(v) > 24 then perform public._err('invalid_name'); end if;
  return v;
end $$;

create or replace function public._gen_code() returns text
language plpgsql volatile as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.games where code = v_code);
  end loop;
  return v_code;
end $$;

-- Lock the game and return it.
create or replace function public._lock_game(p_game uuid) returns public.games
language plpgsql security definer set search_path = public as $$
declare v public.games;
begin
  select * into v from public.games where id = p_game for update;
  if not found then perform public._err('game_not_found'); end if;
  return v;
end $$;

-- The caller's participant row in a game (any status unless p_active_only).
create or replace function public._me(p_game uuid, p_active_only boolean default true)
returns public.game_participants
language plpgsql security definer set search_path = public as $$
declare v public.game_participants;
begin
  select * into v from public.game_participants
   where game_id = p_game and user_id = public._uid();
  if not found then perform public._err('not_a_member'); end if;
  if p_active_only and v.status <> 'active' then perform public._err('not_active'); end if;
  return v;
end $$;

create or replace function public._ensure_profile(p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._uid();
begin
  insert into public.profiles (id, display_name)
  values (v_uid, coalesce(nullif(p_name, ''), 'Agent'))
  on conflict (id) do update
    set display_name = coalesce(nullif(excluded.display_name, ''), public.profiles.display_name);
end $$;

-- Ledger-backed XP award. Returns true if XP was granted (false = duplicate).
create or replace function public._award(
  p_game uuid, p_participant uuid, p_amount int, p_reason text, p_ref uuid
) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_amount <= 0 then return false; end if;
  insert into public.xp_transactions (game_id, participant_id, amount, reason, ref_id)
  values (p_game, p_participant, p_amount, p_reason, p_ref)
  on conflict (participant_id, reason, ref_id) do nothing
  returning id into v_id;
  if v_id is null then return false; end if;
  update public.game_participants set xp = xp + p_amount where id = p_participant;
  update public.profiles p set lifetime_xp = lifetime_xp + p_amount
    from public.game_participants gp
   where gp.id = p_participant and p.id = gp.user_id;
  return true;
end $$;

-- Pick an unused solo mission for a party game (null if the pool is exhausted).
-- Difficulty filtering is ignored in test mode (full pool), but kept for later.
create or replace function public._pick_party_mission(p_game public.games) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select m.id into v_id from public.missions m
   where m.is_active and m.mission_type = 'solo'
     and m.category = any (p_game.categories)
     and (p_game.test_mode or p_game.difficulty_filter is null or m.difficulty = p_game.difficulty_filter)
     and not exists (select 1 from public.mission_assignments a
                      where a.game_id = p_game.id and a.mission_id = m.id and a.round_id is null)
   order by random() limit 1;
  if v_id is null then
    -- fall back to any unused active solo mission
    select m.id into v_id from public.missions m
     where m.is_active and m.mission_type = 'solo'
       and not exists (select 1 from public.mission_assignments a
                        where a.game_id = p_game.id and a.mission_id = m.id and a.round_id is null)
     order by random() limit 1;
  end if;
  return v_id;
end $$;

create or replace function public._assign(
  p_game uuid, p_participant uuid, p_mission uuid, p_source public.assignment_source,
  p_duo_link uuid default null, p_round uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_seq int;
begin
  select count(*) + 1 into v_seq from public.mission_assignments where participant_id = p_participant;
  insert into public.mission_assignments (game_id, participant_id, mission_id, duo_link_id, round_id, source, sequence)
  values (p_game, p_participant, p_mission, p_duo_link, p_round, p_source, v_seq)
  returning id into v_id;
  perform public._event(p_game, p_participant, 'private', 'mission_assigned',
    jsonb_build_object('assignment_id', v_id, 'source', p_source,
      'title', (select title from public.missions where id = p_mission)));
  return v_id;
end $$;

-- Slots used = missions completed or discovered (party mode).
create or replace function public._slots_used(p_participant uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.mission_assignments
   where participant_id = p_participant and round_id is null
     and status in ('completed', 'discovered')
$$;

-- Give the next party mission if the player still has free slots.
create or replace function public._maybe_next_mission(
  p_game public.games, p_participant uuid, p_source public.assignment_source
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_mission uuid;
begin
  if p_game.status <> 'active' then return null; end if;
  if public._slots_used(p_participant) >= p_game.missions_per_player then return null; end if;
  if exists (select 1 from public.mission_assignments where participant_id = p_participant and status = 'active') then
    return null;
  end if;
  v_mission := public._pick_party_mission(p_game);
  if v_mission is null then return null; end if;
  return public._assign(p_game.id, p_participant, v_mission, p_source);
end $$;

-- ---------------------------------------------------------------------------
-- Quick-round mode internals
-- ---------------------------------------------------------------------------
create or replace function public._start_round(p_game public.games) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_players uuid[];
  v_n int;
  v_number int;
  v_round uuid;
  v_holder uuid;
  v_decoy uuid;
  v_easy uuid;
  v_hard uuid;
  v_pid uuid;
begin
  select array_agg(id order by random()) into v_players
    from public.game_participants where game_id = p_game.id and status = 'active';
  v_n := coalesce(array_length(v_players, 1), 0);
  if v_n < 2 then return null; end if;

  select coalesce(max(round_number), 0) + 1 into v_number from public.game_rounds where game_id = p_game.id;

  insert into public.game_rounds (game_id, round_number, ends_at)
  values (p_game.id, v_number, now() + make_interval(mins => p_game.round_minutes))
  returning id into v_round;

  -- ~80% of rounds have a mission holder; ~20% have nobody (players are not told)
  if random() < 0.8 then
    v_holder := v_players[1];
  end if;
  -- ~30% of rounds also have a decoy who must act suspicious (needs 3+ players)
  if v_n >= 3 and random() < 0.3 then
    v_decoy := v_players[2];
  end if;

  if v_holder is not null then
    select m.id into v_easy from public.missions m
     where m.is_active and m.is_quick and m.mission_type = 'solo' and m.difficulty = 'easy'
     order by (exists (select 1 from public.mission_assignments a where a.game_id = p_game.id and a.mission_id = m.id)), random()
     limit 1;
    select m.id into v_hard from public.missions m
     where m.is_active and m.is_quick and m.mission_type = 'solo' and m.difficulty in ('medium', 'hard')
     order by (exists (select 1 from public.mission_assignments a where a.game_id = p_game.id and a.mission_id = m.id)),
              (m.difficulty = 'hard') desc, random()
     limit 1;
    if v_easy is null and v_hard is null then
      v_holder := null;  -- no quick missions configured: nobody round
    end if;
  end if;

  foreach v_pid in array v_players loop
    insert into public.round_roles (round_id, participant_id, role, offered_mission_ids)
    values (
      v_round, v_pid,
      case when v_pid = v_holder then 'holder'::public.round_role
           when v_pid = v_decoy then 'decoy'::public.round_role
           else 'none'::public.round_role end,
      case when v_pid = v_holder then array_remove(array[v_easy, v_hard], null) else '{}'::uuid[] end
    );
  end loop;

  perform public._event(p_game.id, null, 'public', 'round_started', jsonb_build_object('round', v_number));
  return v_round;
end $$;

create or replace function public._resolve_round(p_game public.games, p_round uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_round public.game_rounds;
  v_holder public.game_participants;
  v_decoy public.game_participants;
  v_assignment public.mission_assignments;
  v_mission public.missions;
  v_caught boolean := false;
  v_lines jsonb := '[]'::jsonb;
  v_vote record;
  v_drinks boolean := p_game.drinks_enabled;
  v_has_holder boolean;
  v_has_decoy boolean;
  v_vote_count int;
  v_correct_names text[] := '{}';
begin
  select * into v_round from public.game_rounds where id = p_round for update;
  if not found or v_round.status <> 'active' then return; end if;

  select gp.* into v_holder from public.round_roles rr
    join public.game_participants gp on gp.id = rr.participant_id
   where rr.round_id = p_round and rr.role = 'holder';
  v_has_holder := found;
  select gp.* into v_decoy from public.round_roles rr
    join public.game_participants gp on gp.id = rr.participant_id
   where rr.round_id = p_round and rr.role = 'decoy';
  v_has_decoy := found;

  if v_has_holder then
    select * into v_assignment from public.mission_assignments where round_id = p_round limit 1;
    if found then
      select * into v_mission from public.missions where id = v_assignment.mission_id;
    end if;
  end if;

  -- score the votes
  update public.accusations a
     set status = case when v_has_holder and a.accused_id = v_holder.id then 'correct'::public.accusation_status
                       else 'incorrect'::public.accusation_status end,
         hit_decoy = (v_has_decoy and a.accused_id = v_decoy.id),
         assignment_id = case when v_has_holder and a.accused_id = v_holder.id then v_assignment.id else null end,
         resolved_at = now()
   where a.round_id = p_round and a.status = 'pending';

  select count(*) into v_vote_count from public.accusations where round_id = p_round;
  v_caught := exists (select 1 from public.accusations where round_id = p_round and status = 'correct');

  if not v_has_holder then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('kind', 'info',
      'text', 'Nobody had a mission this round.'));
    if v_vote_count = 0 then
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('kind', 'good',
        'text', 'Nobody fell for it. Everyone stayed cool: +25 XP each.'));
      perform public._award(p_game.id, rr.participant_id, 25, 'round_calm', p_round)
        from public.round_roles rr where rr.round_id = p_round;
    end if;
  else
    if v_caught then
      select array_agg(gp.display_name order by gp.display_name) into v_correct_names
        from public.accusations a join public.game_participants gp on gp.id = a.accuser_id
       where a.round_id = p_round and a.status = 'correct';
      if v_assignment.id is not null then
        update public.mission_assignments set status = 'discovered', discovered_at = now()
         where id = v_assignment.id;
      end if;
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('kind', 'bad',
        'text', v_holder.display_name || ' was caught by ' || array_to_string(v_correct_names, ' & ') || '!'
                || case when v_drinks then ' ' || v_holder.display_name || ' drinks 4 sips.' else '' end));
      perform public._award(p_game.id, a.accuser_id, 75, 'accusation_correct', a.id)
        from public.accusations a where a.round_id = p_round and a.status = 'correct';
    elsif v_assignment.id is not null and v_assignment.status = 'completed' then
      perform public._award(p_game.id, v_holder.id, v_mission.xp_reward, 'round_escape', p_round);
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('kind', 'good',
        'text', v_holder.display_name || ' completed the mission unnoticed (+' || v_mission.xp_reward || ' XP).'
                || case when v_drinks then ' Everyone else drinks 2 sips.' else '' end));
    else
      if v_assignment.id is not null then
        update public.mission_assignments set status = 'expired' where id = v_assignment.id and status = 'active';
      end if;
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('kind', 'info',
        'text', v_holder.display_name || ' had a mission but did not pull it off.'
                || case when v_drinks then ' ' || v_holder.display_name || ' drinks 1 sip.' else '' end));
    end if;
  end if;

  -- wrong accusations
  for v_vote in
    select a.id, a.hit_decoy, acc.display_name as accuser_name, tgt.display_name as accused_name
      from public.accusations a
      join public.game_participants acc on acc.id = a.accuser_id
      join public.game_participants tgt on tgt.id = a.accused_id
     where a.round_id = p_round and a.status = 'incorrect'
     order by a.created_at
  loop
    if v_vote.hit_decoy then
      perform public._award(p_game.id, v_decoy.id, 25, 'round_decoy', v_vote.id);
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('kind', 'decoy',
        'text', v_vote.accuser_name || ' fell for decoy ' || v_vote.accused_name || ' (+25 XP for the decoy).'
                || case when v_drinks then ' ' || v_vote.accused_name || ' hands out 2 sips.' else '' end));
    else
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('kind', 'bad',
        'text', v_vote.accuser_name || ' wrongly accused ' || v_vote.accused_name || '.'
                || case when v_drinks then ' ' || v_vote.accuser_name || ' drinks 2 sips.' else '' end));
    end if;
  end loop;

  if v_has_decoy and not exists (select 1 from public.accusations where round_id = p_round and hit_decoy) then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('kind', 'info',
      'text', v_decoy.display_name || ' was the decoy, but nobody took the bait.'));
  end if;

  update public.game_rounds
     set status = 'resolved', resolved_at = now(),
         outcome = jsonb_build_object(
           'holder', case when v_has_holder then jsonb_build_object('id', v_holder.id, 'name', v_holder.display_name) end,
           'decoy', case when v_has_decoy then jsonb_build_object('id', v_decoy.id, 'name', v_decoy.display_name) end,
           'mission', case when v_mission.id is not null then jsonb_build_object(
                 'title', v_mission.title, 'description', v_mission.description,
                 'difficulty', v_mission.difficulty, 'xp', v_mission.xp_reward) end,
           'completed', coalesce(v_assignment.status = 'completed' or v_assignment.completed_at is not null, false),
           'caught', v_caught,
           'lines', v_lines)
   where id = p_round;

  perform public._event(p_game.id, null, 'public', 'round_resolved',
    jsonb_build_object('round', v_round.round_number, 'caught', v_caught, 'had_holder', v_has_holder));
end $$;

-- ---------------------------------------------------------------------------
-- Ending a game + achievements
-- ---------------------------------------------------------------------------
create or replace function public._award_achievements(p_game uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  create temporary table if not exists _sm_stats (
    participant_id uuid, joined_at timestamptz, xp int, completed int, discovered int,
    made int, correct int, accused int, slots int
  ) on commit drop;
  truncate _sm_stats;

  insert into _sm_stats
  select gp.id, gp.joined_at, gp.xp,
    (select count(*) from public.mission_assignments a where a.participant_id = gp.id and a.status = 'completed'),
    (select count(*) from public.mission_assignments a where a.participant_id = gp.id and a.status = 'discovered'),
    (select count(*) from public.accusations c where c.accuser_id = gp.id and c.status in ('correct','incorrect')),
    (select count(*) from public.accusations c where c.accuser_id = gp.id and c.status = 'correct'),
    (select count(*) from public.accusations c where c.accused_id = gp.id and c.status in ('correct','incorrect')),
    g.missions_per_player
  from public.game_participants gp join public.games g on g.id = gp.game_id
  where gp.game_id = p_game and gp.status = 'active';

  insert into public.achievements (game_id, participant_id, code, title, description)
  select p_game, participant_id, 'mastermind', 'The Mastermind', 'Finished with the most XP.'
    from _sm_stats where xp > 0 and xp = (select max(xp) from _sm_stats)
  on conflict do nothing;

  insert into public.achievements (game_id, participant_id, code, title, description)
  select p_game, participant_id, 'perfect_deceiver', 'The Perfect Deceiver',
         'Completed missions without ever being caught.'
    from _sm_stats where completed > 0 and discovered = 0
  on conflict do nothing;

  insert into public.achievements (game_id, participant_id, code, title, description)
  select p_game, participant_id, 'accusation_machine', 'The Accusation Machine', 'Made the most accusations.'
    from _sm_stats where made > 0 and made = (select max(made) from _sm_stats)
  on conflict do nothing;

  insert into public.achievements (game_id, participant_id, code, title, description)
  select p_game, participant_id, 'sharp_eye', 'The Sharp Eye', 'Caught the most secret agents.'
    from _sm_stats where correct > 0 and correct = (select max(correct) from _sm_stats)
  on conflict do nothing;

  insert into public.achievements (game_id, participant_id, code, title, description)
  select p_game, participant_id, 'most_suspicious', 'The Most Suspicious Player', 'Accused more than anyone else.'
    from _sm_stats where accused > 0 and accused = (select max(accused) from _sm_stats)
  on conflict do nothing;

  insert into public.achievements (game_id, participant_id, code, title, description)
  select p_game, participant_id, 'mission_impossible', 'Mission Impossible', 'Got caught the most.'
    from _sm_stats where discovered > 0 and discovered = (select max(discovered) from _sm_stats)
  on conflict do nothing;

  insert into public.achievements (game_id, participant_id, code, title, description)
  select p_game, s.participant_id, 'completionist', 'The Completionist', 'Completed every mission slot.'
    from _sm_stats s join public.games g on g.id = p_game
   where g.mode = 'party' and s.completed >= s.slots
  on conflict do nothing;
end $$;

create or replace function public._end_game(p_game public.games) returns void
language plpgsql security definer set search_path = public as $$
declare v_round uuid;
begin
  if p_game.status <> 'active' then return; end if;

  if p_game.mode = 'quick' then
    select id into v_round from public.game_rounds where game_id = p_game.id and status = 'active';
    if v_round is not null then perform public._resolve_round(p_game, v_round); end if;
  end if;

  update public.games set status = 'ended', ended_at = now() where id = p_game.id;
  update public.accusations set status = 'expired', resolved_at = now()
   where game_id = p_game.id and status = 'pending';
  update public.mission_assignments set status = 'expired'
   where game_id = p_game.id and status = 'active';
  update public.profiles p set games_played = games_played + 1
    from public.game_participants gp
   where gp.game_id = p_game.id and gp.status = 'active' and p.id = gp.user_id;

  perform public._award_achievements(p_game.id);
  perform public._event(p_game.id, null, 'public', 'game_ended', '{}');
  perform public._bump(p_game.id);
end $$;

-- ---------------------------------------------------------------------------
-- Public RPCs: identity
-- ---------------------------------------------------------------------------
create or replace function public.ensure_profile(p_display_name text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v public.profiles;
begin
  perform public._ensure_profile(case when p_display_name is null then null else public._clean_name(p_display_name) end);
  select * into v from public.profiles where id = public._uid();
  return jsonb_build_object('id', v.id, 'display_name', v.display_name, 'is_admin', v.is_admin,
                            'lifetime_xp', v.lifetime_xp, 'games_played', v.games_played);
end $$;

create or replace function public.get_my_profile() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._uid(); v public.profiles;
begin
  select * into v from public.profiles where id = v_uid;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'id', v.id, 'display_name', v.display_name, 'is_admin', v.is_admin,
    'lifetime_xp', v.lifetime_xp, 'games_played', v.games_played,
    'achievements', coalesce((
      select jsonb_agg(jsonb_build_object('code', a.code, 'title', a.title, 'awarded_at', a.awarded_at)
                       order by a.awarded_at desc)
        from public.achievements a join public.game_participants gp on gp.id = a.participant_id
       where gp.user_id = v_uid), '[]'),
    'games', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'code', g.code, 'title', g.title, 'mode', g.mode,
                                          'status', g.status, 'created_at', g.created_at, 'xp', gp.xp)
                       order by g.created_at desc)
        from public.game_participants gp join public.games g on g.id = gp.game_id
       where gp.user_id = v_uid and gp.status <> 'kicked'), '[]')
  );
end $$;

-- ---------------------------------------------------------------------------
-- Public RPCs: lobby
-- ---------------------------------------------------------------------------
create or replace function public.create_game(
  p_display_name text, p_title text default null, p_mode public.game_mode default 'party'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._uid();
  v_name text := public._clean_name(p_display_name);
  v_title text := coalesce(nullif(trim(p_title), ''), 'Secret Mission');
  v_game public.games;
begin
  perform public._rate_limit('create_game', 10, interval '1 hour');
  perform public._ensure_profile(v_name);
  if char_length(v_title) > 40 then perform public._err('invalid_title'); end if;

  insert into public.games (code, title, mode, created_by, test_mode)
  values (public._gen_code(), v_title, coalesce(p_mode, 'party'), v_uid, false)
  returning * into v_game;

  insert into public.game_participants (game_id, user_id, display_name, is_host, is_ready)
  values (v_game.id, v_uid, v_name, true, true);

  perform public._event(v_game.id, null, 'public', 'game_created', jsonb_build_object('host', v_name));
  perform public._bump(v_game.id);
  return jsonb_build_object('game_id', v_game.id, 'code', v_game.code);
end $$;

create or replace function public.join_game(p_code text, p_display_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._uid();
  v_name text := public._clean_name(p_display_name);
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_game public.games;
  v_me public.game_participants;
  v_max int;
  v_count int;
begin
  perform public._rate_limit('join_game', 30, interval '10 minutes');
  select * into v_game from public.games where code = v_code for update;
  if not found then perform public._err('game_not_found'); end if;
  if v_game.status = 'ended' then perform public._err('game_ended'); end if;

  perform public._ensure_profile(v_name);

  select * into v_me from public.game_participants where game_id = v_game.id and user_id = v_uid;
  if found then
    if v_me.status = 'kicked' then perform public._err('kicked'); end if;
    if v_me.status = 'active' then
      if v_game.status = 'lobby' and v_me.display_name <> v_name then
        if exists (select 1 from public.game_participants where game_id = v_game.id and status = 'active'
                   and lower(display_name) = lower(v_name) and id <> v_me.id) then
          perform public._err('name_taken');
        end if;
        update public.game_participants set display_name = v_name where id = v_me.id;
        perform public._bump(v_game.id);
      end if;
      return jsonb_build_object('game_id', v_game.id, 'code', v_game.code, 'rejoined', true);
    end if;
    -- previously left: come back
    update public.game_participants
       set status = 'active', last_seen_at = now(),
           display_name = case when v_game.status = 'lobby' then v_name else display_name end
     where id = v_me.id;
    perform public._event(v_game.id, v_me.id, 'public', 'player_rejoined', jsonb_build_object('name', v_me.display_name));
    perform public._bump(v_game.id);
    return jsonb_build_object('game_id', v_game.id, 'code', v_game.code, 'rejoined', true);
  end if;

  if v_game.status <> 'lobby' then perform public._err('game_already_started'); end if;

  v_max := case when v_game.mode = 'quick' then 8 else 20 end;
  select count(*) into v_count from public.game_participants where game_id = v_game.id and status = 'active';
  if v_count >= v_max then perform public._err('game_full'); end if;
  if exists (select 1 from public.game_participants where game_id = v_game.id and status = 'active'
             and lower(display_name) = lower(v_name)) then
    perform public._err('name_taken');
  end if;

  insert into public.game_participants (game_id, user_id, display_name)
  values (v_game.id, v_uid, v_name);
  perform public._event(v_game.id, null, 'public', 'player_joined', jsonb_build_object('name', v_name));
  perform public._bump(v_game.id);
  return jsonb_build_object('game_id', v_game.id, 'code', v_game.code, 'rejoined', false);
end $$;

create or replace function public.leave_game(p_game uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_game public.games := public._lock_game(p_game);
  v_me public.game_participants := public._me(p_game);
  v_next uuid;
begin
  if v_game.status = 'ended' then return; end if;
  update public.game_participants set status = 'left', is_ready = false, is_host = false where id = v_me.id;

  if v_game.status = 'active' then
    -- close open accusations involving the leaver; refund the accuser
    update public.game_participants gp set accusations_left = least(2, accusations_left + 1)
      from public.accusations a
     where a.game_id = p_game and a.status = 'pending' and a.round_id is null
       and a.accused_id = v_me.id and gp.id = a.accuser_id;
    update public.accusations set status = 'cancelled', resolved_at = now()
     where game_id = p_game and status = 'pending' and (accused_id = v_me.id or accuser_id = v_me.id);
  end if;

  if v_me.is_host then
    select id into v_next from public.game_participants
     where game_id = p_game and status = 'active' order by joined_at limit 1;
    if v_next is not null then
      update public.game_participants set is_host = true, is_ready = true where id = v_next;
      perform public._event(p_game, null, 'public', 'host_changed',
        jsonb_build_object('name', (select display_name from public.game_participants where id = v_next)));
    end if;
  end if;

  perform public._event(p_game, null, 'public', 'player_left', jsonb_build_object('name', v_me.display_name));

  if not exists (select 1 from public.game_participants where game_id = p_game and status = 'active') then
    if v_game.status = 'active' then
      perform public._end_game(v_game);
    end if;
  elsif v_game.status = 'active' and
        (select count(*) from public.game_participants where game_id = p_game and status = 'active') < 2 then
    perform public._end_game(v_game);
  end if;
  perform public._bump(p_game);
end $$;

create or replace function public.kick_participant(p_game uuid, p_participant uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_game public.games := public._lock_game(p_game);
  v_me public.game_participants := public._me(p_game);
begin
  if not v_me.is_host then perform public._err('not_host'); end if;
  if v_game.status <> 'lobby' then perform public._err('not_in_lobby'); end if;
  if p_participant = v_me.id then perform public._err('cannot_kick_self'); end if;
  update public.game_participants set status = 'kicked', is_ready = false
   where id = p_participant and game_id = p_game and status = 'active';
  if not found then perform public._err('player_not_found'); end if;
  perform public._bump(p_game);
end $$;

create or replace function public.set_ready(p_game uuid, p_ready boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_game public.games := public._lock_game(p_game);
  v_me public.game_participants := public._me(p_game);
begin
  if v_game.status <> 'lobby' then perform public._err('not_in_lobby'); end if;
  update public.game_participants set is_ready = coalesce(p_ready, false) where id = v_me.id;
  perform public._bump(p_game);
end $$;

create or replace function public.heartbeat(p_game uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.game_participants set last_seen_at = now()
   where game_id = p_game and user_id = public._uid() and status = 'active';
end $$;

create or replace function public.update_settings(p_game uuid, p_settings jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_game public.games := public._lock_game(p_game);
  v_me public.game_participants := public._me(p_game);
  s jsonb := coalesce(p_settings, '{}');
  v_title text;
  v_cats public.mission_category[];
begin
  if not v_me.is_host then perform public._err('not_host'); end if;
  if v_game.status <> 'lobby' then perform public._err('not_in_lobby'); end if;

  if s ? 'title' then
    v_title := trim(s ->> 'title');
    if v_title is null or char_length(v_title) not between 1 and 40 then perform public._err('invalid_title'); end if;
  end if;
  if s ? 'categories' then
    begin
      select array_agg(distinct x::public.mission_category) into v_cats
        from jsonb_array_elements_text(s -> 'categories') x;
    exception when others then
      perform public._err('invalid_settings');
    end;
    if v_cats is null or array_length(v_cats, 1) is null then perform public._err('no_categories'); end if;
  end if;

  begin
    update public.games set
      title = coalesce(v_title, title),
      mode = case when s ? 'mode' then (s ->> 'mode')::public.game_mode else mode end,
      missions_per_player = case when s ? 'missions_per_player' then (s ->> 'missions_per_player')::int else missions_per_player end,
      categories = coalesce(v_cats, categories),
      duo_enabled = case when s ? 'duo_enabled' then (s ->> 'duo_enabled')::boolean else duo_enabled end,
      host_wants_duo = case when s ? 'host_wants_duo' then (s ->> 'host_wants_duo')::boolean else host_wants_duo end,
      reassign_on_discovery = case when s ? 'reassign_on_discovery' then (s ->> 'reassign_on_discovery')::boolean else reassign_on_discovery end,
      duration_minutes = case when s ? 'duration_minutes' then nullif(s ->> 'duration_minutes', '')::int else duration_minutes end,
      test_mode = case when s ? 'test_mode' then (s ->> 'test_mode')::boolean else test_mode end,
      difficulty_filter = case when s ? 'difficulty_filter' then nullif(s ->> 'difficulty_filter', '')::public.mission_difficulty else difficulty_filter end,
      round_minutes = case when s ? 'round_minutes' then (s ->> 'round_minutes')::int else round_minutes end,
      drinks_enabled = case when s ? 'drinks_enabled' then (s ->> 'drinks_enabled')::boolean else drinks_enabled end
    where id = p_game;
  exception
    when check_violation or invalid_text_representation or numeric_value_out_of_range then
      perform public._err('invalid_settings');
  end;
  perform public._bump(p_game);
end $$;

-- ---------------------------------------------------------------------------
-- Public RPCs: starting the game + mission assignment engine
-- ---------------------------------------------------------------------------
create or replace function public.start_game(p_game uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_game public.games := public._lock_game(p_game);
  v_me public.game_participants := public._me(p_game);
  v_players uuid[];
  v_queue uuid[];
  v_n int;
  v_min int;
  v_max_pairs int;
  v_pairs_done int := 0;
  v_pair record;
  v_link uuid;
  v_pa uuid;
  v_pb uuid;
  v_pid uuid;
  v_mission uuid;
begin
  if not v_me.is_host then perform public._err('not_host'); end if;
  if v_game.status <> 'lobby' then perform public._err('not_in_lobby'); end if;

  select array_agg(id order by random()) into v_players
    from public.game_participants where game_id = p_game and status = 'active';
  v_n := coalesce(array_length(v_players, 1), 0);
  v_min := case when v_game.test_mode then 2 else 3 end;
  if v_n < v_min then perform public._err('not_enough_players'); end if;

  update public.games
     set status = 'active', started_at = now(),
         ends_at = case when duration_minutes is not null then now() + make_interval(mins => duration_minutes) end
   where id = p_game
   returning * into v_game;
  update public.game_participants set accusations_left = 2, is_ready = true
   where game_id = p_game and status = 'active';

  if v_game.mode = 'quick' then
    perform public._start_round(v_game);
  else
    v_queue := v_players;
    -- the host may opt in to receiving a duo role (still random within the pair)
    if v_game.host_wants_duo then
      v_queue := array_prepend(v_me.id, array_remove(v_queue, v_me.id));
    end if;

    -- Duo missions: only with 4+ players so partners can't trivially deduce each
    -- other. Both halves are assigned together or the pair is skipped.
    if v_game.duo_enabled and v_n >= 4 then
      v_max_pairs := greatest(1, v_n / 5);
      for v_pair in
        select dp.* from public.duo_mission_pairs dp
          join public.missions ma on ma.id = dp.mission_a_id
          join public.missions mb on mb.id = dp.mission_b_id
         where dp.is_active and ma.is_active and mb.is_active
           and (ma.category = any (v_game.categories) or mb.category = any (v_game.categories))
         order by random()
      loop
        exit when v_pairs_done >= v_max_pairs or coalesce(array_length(v_queue, 1), 0) < 2;
        v_pa := v_queue[1];
        v_pb := v_queue[2];
        v_queue := v_queue[3:];
        if random() < 0.5 then  -- randomise which role the first player gets
          v_pid := v_pa; v_pa := v_pb; v_pb := v_pid;
        end if;
        insert into public.game_duo_links (game_id, pair_id, participant_a_id, participant_b_id)
        values (p_game, v_pair.id, v_pa, v_pb) returning id into v_link;
        perform public._assign(p_game, v_pa, v_pair.mission_a_id, 'start', v_link);
        perform public._assign(p_game, v_pb, v_pair.mission_b_id, 'start', v_link);
        v_pairs_done := v_pairs_done + 1;
      end loop;
    end if;

    foreach v_pid in array coalesce(v_queue, '{}') loop
      v_mission := public._pick_party_mission(v_game);
      if v_mission is null then perform public._err('not_enough_missions'); end if;
      perform public._assign(p_game, v_pid, v_mission, 'start');
    end loop;
  end if;

  perform public._event(p_game, null, 'public', 'game_started', jsonb_build_object('players', v_n));
  perform public._bump(p_game);
end $$;

-- ---------------------------------------------------------------------------
-- Public RPCs: gameplay
-- ---------------------------------------------------------------------------
create or replace function public.sync_game(p_game uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_game public.games;
  v_round public.game_rounds;
begin
  perform public._me(p_game, false);
  v_game := public._lock_game(p_game);
  if v_game.status <> 'active' then return; end if;

  if v_game.ends_at is not null and v_game.ends_at <= now() then
    perform public._end_game(v_game);
    return;
  end if;

  if v_game.mode = 'quick' then
    select * into v_round from public.game_rounds where game_id = p_game and status = 'active';
    if found and v_round.ends_at <= now() then
      perform public._resolve_round(v_game, v_round.id);
      perform public._start_round(v_game);
      perform public._bump(p_game);
    elsif not found then
      perform public._start_round(v_game);
      perform public._bump(p_game);
    end if;
  end if;
end $$;

create or replace function public.next_round(p_game uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_game public.games := public._lock_game(p_game);
  v_me public.game_participants := public._me(p_game);
  v_round uuid;
begin
  if not v_me.is_host then perform public._err('not_host'); end if;
  if v_game.status <> 'active' then perform public._err('game_not_active'); end if;
  if v_game.mode <> 'quick' then perform public._err('wrong_mode'); end if;
  select id into v_round from public.game_rounds where game_id = p_game and status = 'active';
  if v_round is not null then perform public._resolve_round(v_game, v_round); end if;
  perform public._start_round(v_game);
  perform public._bump(p_game);
end $$;

create or replace function public.choose_round_mission(p_round uuid, p_mission uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_round public.game_rounds;
  v_game public.games;
  v_me public.game_participants;
  v_role public.round_roles;
begin
  select * into v_round from public.game_rounds where id = p_round;
  if not found then perform public._err('round_not_found'); end if;
  v_game := public._lock_game(v_round.game_id);
  v_me := public._me(v_round.game_id);
  if v_game.status <> 'active' then perform public._err('game_not_active'); end if;
  select * into v_round from public.game_rounds where id = p_round;
  if v_round.status <> 'active' or v_round.ends_at <= now() then perform public._err('round_over'); end if;
  select * into v_role from public.round_roles where round_id = p_round and participant_id = v_me.id;
  if not found or v_role.role <> 'holder' then perform public._err('not_holder'); end if;
  if not (p_mission = any (v_role.offered_mission_ids)) then perform public._err('invalid_mission'); end if;
  if exists (select 1 from public.mission_assignments where round_id = p_round) then
    perform public._err('already_chosen');
  end if;
  perform public._assign(v_game.id, v_me.id, p_mission, 'round', null, p_round);
  perform public._bump(v_game.id);
end $$;

create or replace function public.complete_mission(p_assignment uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_a public.mission_assignments;
  v_game public.games;
  v_me public.game_participants;
  v_mission public.missions;
  v_round public.game_rounds;
  v_link public.game_duo_links;
  v_partner_assignment public.mission_assignments;
  v_pair public.duo_mission_pairs;
  v_min_seconds int;
  v_xp int := 0;
  v_next uuid;
begin
  select * into v_a from public.mission_assignments where id = p_assignment;
  if not found then perform public._err('mission_not_found'); end if;
  v_game := public._lock_game(v_a.game_id);
  v_me := public._me(v_a.game_id);
  select * into v_a from public.mission_assignments where id = p_assignment for update;

  if v_a.participant_id <> v_me.id then perform public._err('not_your_mission'); end if;
  if v_game.status <> 'active' then perform public._err('game_not_active'); end if;
  if v_game.ends_at is not null and v_game.ends_at <= now() then perform public._err('game_not_active'); end if;
  if v_a.status <> 'active' then perform public._err('mission_not_active'); end if;

  if v_a.round_id is not null then
    select * into v_round from public.game_rounds where id = v_a.round_id;
    if v_round.status <> 'active' or v_round.ends_at <= now() then perform public._err('round_over'); end if;
  end if;

  -- server-side sanity check: no instant completions outside test mode
  v_min_seconds := case when v_game.test_mode then 0 when v_a.round_id is not null then 20 else 60 end;
  if now() < v_a.assigned_at + make_interval(secs => v_min_seconds) then
    perform public._err('too_soon');
  end if;

  select * into v_mission from public.missions where id = v_a.mission_id;
  update public.mission_assignments set status = 'completed', completed_at = now() where id = v_a.id;

  if v_a.round_id is null then
    -- party mode: XP now
    if public._award(v_game.id, v_me.id, v_mission.xp_reward, 'mission_completed', v_a.id) then
      v_xp := v_mission.xp_reward;
    end if;

    -- duo bonus once both halves are completed
    if v_a.duo_link_id is not null then
      select * into v_link from public.game_duo_links where id = v_a.duo_link_id for update;
      select * into v_partner_assignment from public.mission_assignments
       where duo_link_id = v_link.id and id <> v_a.id;
      if found and v_partner_assignment.status = 'completed' and not v_link.bonus_awarded then
        select * into v_pair from public.duo_mission_pairs where id = v_link.pair_id;
        perform public._award(v_game.id, v_link.participant_a_id, v_pair.bonus_xp, 'duo_bonus', v_link.id);
        perform public._award(v_game.id, v_link.participant_b_id, v_pair.bonus_xp, 'duo_bonus', v_link.id);
        update public.game_duo_links set bonus_awarded = true where id = v_link.id;
        -- the bonus is announced privately without naming the partner
        perform public._event(v_game.id, v_link.participant_a_id, 'private', 'duo_bonus',
          jsonb_build_object('xp', v_pair.bonus_xp));
        perform public._event(v_game.id, v_link.participant_b_id, 'private', 'duo_bonus',
          jsonb_build_object('xp', v_pair.bonus_xp));
      end if;
    end if;
  end if;

  insert into public.mission_completions (assignment_id, game_id, participant_id, xp_awarded)
  values (v_a.id, v_game.id, v_me.id, v_xp);

  perform public._event(v_game.id, v_me.id, 'private', 'mission_completed',
    jsonb_build_object('assignment_id', v_a.id, 'title', v_mission.title, 'xp', v_xp,
                       'pending_round', v_a.round_id is not null));
  perform public._event(v_game.id, v_me.id, 'after_end', 'mission_completed',
    jsonb_build_object('name', v_me.display_name, 'title', v_mission.title,
                       'seconds', extract(epoch from now() - v_a.assigned_at)::int));

  if v_a.round_id is null then
    v_next := public._maybe_next_mission(v_game, v_me.id, 'completion');
  end if;

  perform public._bump(v_game.id);
  return jsonb_build_object('xp', v_xp, 'next_assignment_id', v_next);
end $$;

create or replace function public.accuse(p_game uuid, p_accused uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_game public.games := public._lock_game(p_game);
  v_me public.game_participants := public._me(p_game);
  v_target public.game_participants;
  v_round public.game_rounds;
  v_id uuid;
begin
  if v_game.status <> 'active' or (v_game.ends_at is not null and v_game.ends_at <= now()) then
    perform public._err('game_not_active');
  end if;
  select * into v_target from public.game_participants where id = p_accused and game_id = p_game;
  if not found then perform public._err('player_not_found'); end if;
  if v_target.id = v_me.id then perform public._err('cannot_accuse_self'); end if;
  if v_target.status <> 'active' then perform public._err('player_not_active'); end if;

  if v_game.mode = 'quick' then
    select * into v_round from public.game_rounds where game_id = p_game and status = 'active';
    if not found or v_round.ends_at <= now() then perform public._err('round_over'); end if;
    if exists (select 1 from public.accusations where round_id = v_round.id and accuser_id = v_me.id) then
      perform public._err('already_voted');
    end if;
    insert into public.accusations (game_id, round_id, accuser_id, accused_id)
    values (p_game, v_round.id, v_me.id, v_target.id) returning id into v_id;
    perform public._bump(p_game);
    return jsonb_build_object('accusation_id', v_id);
  end if;

  -- party mode
  if v_me.accusations_left <= 0 then perform public._err('no_accusations_left'); end if;
  if exists (select 1 from public.accusations where accuser_id = v_me.id and status = 'pending') then
    perform public._err('accusation_pending');
  end if;
  if not v_game.test_mode and v_me.last_accusation_at is not null
     and v_me.last_accusation_at > now() - interval '30 seconds' then
    perform public._err('cooldown');
  end if;

  insert into public.accusations (game_id, accuser_id, accused_id)
  values (p_game, v_me.id, v_target.id) returning id into v_id;
  update public.game_participants
     set accusations_left = accusations_left - 1, last_accusation_at = now()
   where id = v_me.id;

  perform public._event(p_game, v_target.id, 'private', 'accused',
    jsonb_build_object('accusation_id', v_id, 'by', v_me.display_name));
  perform public._event(p_game, v_me.id, 'private', 'accusation_made',
    jsonb_build_object('accusation_id', v_id, 'target', v_target.display_name));
  perform public._bump(p_game);
  return jsonb_build_object('accusation_id', v_id);
end $$;

-- The accused answers honestly whether the accuser guessed their mission.
create or replace function public.respond_accusation(p_accusation uuid, p_correct boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_acc public.accusations;
  v_game public.games;
  v_me public.game_participants;
  v_accuser public.game_participants;
  v_a public.mission_assignments;
  v_mission public.missions;
  v_next uuid;
begin
  select * into v_acc from public.accusations where id = p_accusation;
  if not found then perform public._err('accusation_not_found'); end if;
  v_game := public._lock_game(v_acc.game_id);
  v_me := public._me(v_acc.game_id);
  select * into v_acc from public.accusations where id = p_accusation for update;

  if v_acc.round_id is not null then perform public._err('wrong_mode'); end if;
  if v_acc.accused_id <> v_me.id then perform public._err('not_your_accusation'); end if;
  if v_acc.status <> 'pending' then perform public._err('accusation_closed'); end if;
  if v_game.status <> 'active' then perform public._err('game_not_active'); end if;
  select * into v_accuser from public.game_participants where id = v_acc.accuser_id;

  if p_correct then
    select * into v_a from public.mission_assignments
     where participant_id = v_me.id and status = 'active' for update;
    if not found then perform public._err('no_active_mission'); end if;
    select * into v_mission from public.missions where id = v_a.mission_id;

    update public.accusations set status = 'correct', assignment_id = v_a.id, resolved_at = now()
     where id = v_acc.id;
    update public.mission_assignments set status = 'discovered', discovered_at = now() where id = v_a.id;
    perform public._award(v_game.id, v_accuser.id, 75, 'accusation_correct', v_acc.id);

    -- only the accuser gets to see the revealed mission
    perform public._event(v_game.id, v_accuser.id, 'private', 'accusation_correct',
      jsonb_build_object('accusation_id', v_acc.id, 'target', v_me.display_name,
                         'title', v_mission.title, 'description', v_mission.description, 'xp', 75));
    perform public._event(v_game.id, v_me.id, 'private', 'mission_discovered',
      jsonb_build_object('accusation_id', v_acc.id, 'by', v_accuser.display_name, 'title', v_mission.title));
    perform public._event(v_game.id, null, 'after_end', 'accusation_correct',
      jsonb_build_object('accuser', v_accuser.display_name, 'accused', v_me.display_name, 'title', v_mission.title));

    if v_game.reassign_on_discovery then
      v_next := public._maybe_next_mission(v_game, v_me.id, 'discovery');
    end if;
  else
    update public.accusations set status = 'incorrect', resolved_at = now() where id = v_acc.id;
    perform public._event(v_game.id, v_accuser.id, 'private', 'accusation_incorrect',
      jsonb_build_object('accusation_id', v_acc.id, 'target', v_me.display_name));
    perform public._event(v_game.id, v_me.id, 'private', 'accusation_survived',
      jsonb_build_object('accusation_id', v_acc.id, 'by', v_accuser.display_name));
    perform public._event(v_game.id, null, 'after_end', 'accusation_incorrect',
      jsonb_build_object('accuser', v_accuser.display_name, 'accused', v_me.display_name));
  end if;

  perform public._bump(v_game.id);
  return jsonb_build_object('status', case when p_correct then 'correct' else 'incorrect' end,
                            'next_assignment_id', v_next);
end $$;

create or replace function public.cancel_accusation(p_accusation uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_acc public.accusations;
  v_game public.games;
  v_me public.game_participants;
begin
  select * into v_acc from public.accusations where id = p_accusation;
  if not found then perform public._err('accusation_not_found'); end if;
  v_game := public._lock_game(v_acc.game_id);
  v_me := public._me(v_acc.game_id);
  select * into v_acc from public.accusations where id = p_accusation for update;
  if v_acc.accuser_id <> v_me.id then perform public._err('not_your_accusation'); end if;
  if v_acc.status <> 'pending' or v_acc.round_id is not null then perform public._err('accusation_closed'); end if;
  update public.accusations set status = 'cancelled', resolved_at = now() where id = v_acc.id;
  update public.game_participants set accusations_left = least(2, accusations_left + 1) where id = v_me.id;
  perform public._bump(v_game.id);
end $$;

create or replace function public.end_game(p_game uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_game public.games := public._lock_game(p_game);
  v_me public.game_participants := public._me(p_game);
begin
  if not v_me.is_host then perform public._err('not_host'); end if;
  if v_game.status <> 'active' then perform public._err('game_not_active'); end if;
  perform public._end_game(v_game);
end $$;

-- ---------------------------------------------------------------------------
-- Public RPCs: reading state (tailored per caller)
-- ---------------------------------------------------------------------------
create or replace function public.get_game_state(p_game uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_game public.games;
  v_me public.game_participants;
  v_a public.mission_assignments;
  v_m public.missions;
  v_round public.game_rounds;
  v_role public.round_roles;
  v_last public.game_rounds;
  v_result jsonb;
  v_mission jsonb;
  v_offers jsonb;
  v_round_json jsonb;
  v_last_json jsonb;
  v_min_seconds int;
begin
  select * into v_game from public.games where id = p_game;
  if not found then perform public._err('game_not_found'); end if;
  select * into v_me from public.game_participants where game_id = p_game and user_id = public._uid();
  if not found then perform public._err('not_a_member'); end if;

  -- my current mission
  select * into v_a from public.mission_assignments where participant_id = v_me.id and status = 'active';
  if found then
    select * into v_m from public.missions where id = v_a.mission_id;
    v_min_seconds := case when v_game.test_mode then 0 when v_a.round_id is not null then 20 else 60 end;
    v_mission := jsonb_build_object(
      'assignment_id', v_a.id, 'title', v_m.title, 'description', v_m.description,
      'instructions', v_m.instructions, 'completion_criteria', v_m.completion_criteria,
      'difficulty', v_m.difficulty, 'category', v_m.category, 'xp_reward', v_m.xp_reward,
      'assigned_at', v_a.assigned_at, 'source', v_a.source, 'sequence', v_a.sequence,
      'can_complete_at', v_a.assigned_at + make_interval(secs => v_min_seconds));
  end if;

  -- quick-round info
  if v_game.mode = 'quick' then
    select * into v_round from public.game_rounds where game_id = p_game and status = 'active';
    if found then
      select * into v_role from public.round_roles where round_id = v_round.id and participant_id = v_me.id;
      if v_role.role = 'holder' and not exists (select 1 from public.mission_assignments where round_id = v_round.id) then
        select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'description', m.description,
                 'difficulty', m.difficulty, 'xp_reward', m.xp_reward) order by m.xp_reward), '[]')
          into v_offers
          from public.missions m where m.id = any (v_role.offered_mission_ids);
      end if;
      v_round_json := jsonb_build_object(
        'id', v_round.id, 'number', v_round.round_number, 'starts_at', v_round.starts_at,
        'ends_at', v_round.ends_at,
        'my_role', coalesce(v_role.role::text, 'none'),
        'my_vote', (select accused_id from public.accusations where round_id = v_round.id and accuser_id = v_me.id),
        'completed', exists (select 1 from public.mission_assignments where round_id = v_round.id
                             and participant_id = v_me.id and status = 'completed'),
        'offers', v_offers);
    end if;
    select * into v_last from public.game_rounds where game_id = p_game and status = 'resolved'
     order by round_number desc limit 1;
    if found then
      v_last_json := jsonb_build_object('id', v_last.id, 'number', v_last.round_number,
                                        'resolved_at', v_last.resolved_at, 'outcome', v_last.outcome);
    end if;
  end if;

  v_result := jsonb_build_object(
    'server_now', now(),
    'game', jsonb_build_object(
      'id', v_game.id, 'code', v_game.code, 'title', v_game.title, 'mode', v_game.mode,
      'status', v_game.status, 'missions_per_player', v_game.missions_per_player,
      'categories', to_jsonb(v_game.categories), 'duo_enabled', v_game.duo_enabled,
      'host_wants_duo', v_game.host_wants_duo, 'reassign_on_discovery', v_game.reassign_on_discovery,
      'duration_minutes', v_game.duration_minutes, 'test_mode', v_game.test_mode,
      'difficulty_filter', v_game.difficulty_filter, 'round_minutes', v_game.round_minutes,
      'drinks_enabled', v_game.drinks_enabled,
      'started_at', v_game.started_at, 'ends_at', v_game.ends_at, 'ended_at', v_game.ended_at,
      'created_at', v_game.created_at),
    'me', jsonb_build_object(
      'participant_id', v_me.id, 'display_name', v_me.display_name, 'is_host', v_me.is_host,
      'is_ready', v_me.is_ready, 'status', v_me.status, 'xp', v_me.xp,
      'accusations_left', v_me.accusations_left,
      'last_accusation_at', v_me.last_accusation_at,
      'completed', (select count(*) from public.mission_assignments where participant_id = v_me.id and status = 'completed'),
      'discovered', (select count(*) from public.mission_assignments where participant_id = v_me.id and status = 'discovered'),
      'slots', v_game.missions_per_player),
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', gp.id, 'display_name', gp.display_name, 'is_host', gp.is_host,
               'is_ready', gp.is_ready, 'status', gp.status, 'is_me', gp.id = v_me.id,
               'online', gp.last_seen_at > now() - interval '45 seconds',
               -- others' XP only once the game is over
               'xp', case when v_game.status = 'ended' or gp.id = v_me.id then gp.xp end)
             order by gp.joined_at)
        from public.game_participants gp
       where gp.game_id = p_game and gp.status in ('active', 'left')), '[]'),
    'my_mission', v_mission,
    'round', v_round_json,
    'last_round', v_last_json,
    'incoming_accusations', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'by', acc.display_name, 'created_at', a.created_at)
             order by a.created_at)
        from public.accusations a join public.game_participants acc on acc.id = a.accuser_id
       where a.accused_id = v_me.id and a.status = 'pending' and a.round_id is null), '[]'),
    'my_accusations', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'accused_id', a.accused_id, 'accused', tgt.display_name, 'status', a.status,
               'created_at', a.created_at, 'resolved_at', a.resolved_at,
               'revealed_mission', case when a.status = 'correct' then (
                  select jsonb_build_object('title', m.title, 'description', m.description)
                    from public.mission_assignments ma join public.missions m on m.id = ma.mission_id
                   where ma.id = a.assignment_id) end)
             order by a.created_at desc)
        from public.accusations a join public.game_participants tgt on tgt.id = a.accused_id
       where a.accuser_id = v_me.id and a.round_id is null), '[]'),
    'logbook', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'type', e.type, 'payload', e.payload,
                                          'created_at', e.created_at, 'visibility', e.visibility)
             order by e.created_at desc, e.id desc)
        from (select * from public.game_events e
               where e.game_id = p_game
                 and ((e.visibility = 'public')
                      or (e.visibility = 'private' and e.participant_id = v_me.id))
               order by e.created_at desc, e.id desc limit 60) e), '[]'),
    'xp_history', coalesce((
      select jsonb_agg(jsonb_build_object('amount', x.amount, 'reason', x.reason, 'created_at', x.created_at)
             order by x.created_at desc)
        from public.xp_transactions x where x.participant_id = v_me.id), '[]'),
    'achievements', coalesce((
      select jsonb_agg(jsonb_build_object('code', a.code, 'title', a.title, 'description', a.description))
        from public.achievements a where a.participant_id = v_me.id), '[]')
  );
  return v_result;
end $$;

-- The Wrapped retrospective: everything, but only once the game has ended.
create or replace function public.get_wrapped(p_game uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_game public.games;
begin
  select * into v_game from public.games where id = p_game;
  if not found then perform public._err('game_not_found'); end if;
  if not public.is_game_member(p_game) then perform public._err('not_a_member'); end if;
  if v_game.status <> 'ended' then perform public._err('game_not_ended'); end if;

  return jsonb_build_object(
    'game', jsonb_build_object('id', v_game.id, 'title', v_game.title, 'code', v_game.code, 'mode', v_game.mode,
                               'started_at', v_game.started_at, 'ended_at', v_game.ended_at,
                               'drinks_enabled', v_game.drinks_enabled),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', gp.id, 'name', gp.display_name, 'xp', gp.xp, 'is_host', gp.is_host, 'status', gp.status,
        'missions', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'title', m.title, 'description', m.description, 'difficulty', m.difficulty,
                   'category', m.category, 'status', a.status, 'source', a.source,
                   'round', (select round_number from public.game_rounds r where r.id = a.round_id),
                   'seconds', case when a.completed_at is not null then extract(epoch from a.completed_at - a.assigned_at)::int end,
                   'duo_partner', case when a.duo_link_id is not null then (
                      select p2.display_name from public.game_duo_links l
                        join public.game_participants p2
                          on p2.id = case when l.participant_a_id = gp.id then l.participant_b_id else l.participant_a_id end
                       where l.id = a.duo_link_id) end)
                 order by a.assigned_at)
            from public.mission_assignments a join public.missions m on m.id = a.mission_id
           where a.participant_id = gp.id), '[]'),
        'completed', (select count(*) from public.mission_assignments a where a.participant_id = gp.id and a.status = 'completed'),
        'discovered', (select count(*) from public.mission_assignments a where a.participant_id = gp.id and a.status = 'discovered'),
        'accusations_made', (select count(*) from public.accusations c where c.accuser_id = gp.id and c.status in ('correct','incorrect')),
        'accusations_correct', (select count(*) from public.accusations c where c.accuser_id = gp.id and c.status = 'correct'),
        'times_accused', (select count(*) from public.accusations c where c.accused_id = gp.id and c.status in ('correct','incorrect')),
        'decoy_hits', (select count(*) from public.accusations c where c.accused_id = gp.id and c.hit_decoy),
        'achievements', coalesce((select jsonb_agg(jsonb_build_object('code', ac.code, 'title', ac.title, 'description', ac.description))
                                    from public.achievements ac where ac.participant_id = gp.id), '[]'))
      order by gp.xp desc, gp.joined_at)
      from public.game_participants gp where gp.game_id = p_game and gp.status in ('active', 'left')), '[]'),
    'duos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', dp.title, 'bonus_awarded', l.bonus_awarded,
        'a', jsonb_build_object('name', pa.display_name, 'mission', ma.title),
        'b', jsonb_build_object('name', pb.display_name, 'mission', mb.title)))
        from public.game_duo_links l
        join public.duo_mission_pairs dp on dp.id = l.pair_id
        join public.game_participants pa on pa.id = l.participant_a_id
        join public.game_participants pb on pb.id = l.participant_b_id
        join public.missions ma on ma.id = dp.mission_a_id
        join public.missions mb on mb.id = dp.mission_b_id
       where l.game_id = p_game), '[]'),
    'accusations', coalesce((
      select jsonb_agg(jsonb_build_object('accuser', acc.display_name, 'accused', tgt.display_name,
               'status', a.status, 'hit_decoy', a.hit_decoy, 'created_at', a.created_at,
               'round', (select round_number from public.game_rounds r where r.id = a.round_id))
             order by a.created_at)
        from public.accusations a
        join public.game_participants acc on acc.id = a.accuser_id
        join public.game_participants tgt on tgt.id = a.accused_id
       where a.game_id = p_game and a.status in ('correct', 'incorrect')), '[]'),
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object('number', r.round_number, 'outcome', r.outcome) order by r.round_number)
        from public.game_rounds r where r.game_id = p_game and r.status = 'resolved'), '[]'),
    'totals', jsonb_build_object(
      'missions_completed', (select count(*) from public.mission_assignments where game_id = p_game and status = 'completed'),
      'missions_discovered', (select count(*) from public.mission_assignments where game_id = p_game and status = 'discovered'),
      'accusations', (select count(*) from public.accusations where game_id = p_game and status in ('correct','incorrect')),
      'xp', (select coalesce(sum(amount), 0) from public.xp_transactions where game_id = p_game),
      'fastest_completion', (
        select jsonb_build_object('name', gp.display_name, 'title', m.title,
                                  'seconds', extract(epoch from a.completed_at - a.assigned_at)::int)
          from public.mission_assignments a
          join public.game_participants gp on gp.id = a.participant_id
          join public.missions m on m.id = a.mission_id
         where a.game_id = p_game and a.status = 'completed'
         order by a.completed_at - a.assigned_at limit 1),
      'duration_seconds', extract(epoch from coalesce(v_game.ended_at, now()) - v_game.started_at)::int)
  );
end $$;

-- ---------------------------------------------------------------------------
-- Admin: mission management (requires profiles.is_admin)
-- ---------------------------------------------------------------------------
create or replace function public._require_admin() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = public._uid() and is_admin) then
    perform public._err('not_admin');
  end if;
end $$;

create or replace function public.admin_list_missions() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_admin();
  return jsonb_build_object(
    'missions', coalesce((select jsonb_agg(to_jsonb(m) order by m.category, m.difficulty, m.title)
                            from public.missions m), '[]'),
    'pairs', coalesce((select jsonb_agg(to_jsonb(p) order by p.title) from public.duo_mission_pairs p), '[]'));
end $$;

create or replace function public.admin_upsert_mission(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public._require_admin();
  begin
    if p ? 'id' and nullif(p ->> 'id', '') is not null then
      update public.missions set
        title = p ->> 'title', description = p ->> 'description',
        difficulty = (p ->> 'difficulty')::public.mission_difficulty,
        category = (p ->> 'category')::public.mission_category,
        mission_type = coalesce((p ->> 'mission_type')::public.mission_type, mission_type),
        xp_reward = (p ->> 'xp_reward')::int,
        is_active = coalesce((p ->> 'is_active')::boolean, is_active),
        is_quick = coalesce((p ->> 'is_quick')::boolean, is_quick),
        instructions = nullif(p ->> 'instructions', ''),
        completion_criteria = nullif(p ->> 'completion_criteria', '')
      where id = (p ->> 'id')::uuid returning id into v_id;
      if v_id is null then perform public._err('mission_not_found'); end if;
    else
      insert into public.missions (title, description, difficulty, category, mission_type, xp_reward,
                                   is_active, is_quick, instructions, completion_criteria)
      values (p ->> 'title', p ->> 'description', (p ->> 'difficulty')::public.mission_difficulty,
              (p ->> 'category')::public.mission_category,
              coalesce((p ->> 'mission_type')::public.mission_type, 'solo'),
              coalesce((p ->> 'xp_reward')::int, 100), coalesce((p ->> 'is_active')::boolean, true),
              coalesce((p ->> 'is_quick')::boolean, false),
              nullif(p ->> 'instructions', ''), nullif(p ->> 'completion_criteria', ''))
      returning id into v_id;
    end if;
  exception
    when check_violation or not_null_violation or invalid_text_representation then
      perform public._err('invalid_mission');
  end;
  return v_id;
end $$;

create or replace function public.admin_upsert_duo_pair(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_a uuid; v_b uuid;
begin
  perform public._require_admin();
  v_a := (p ->> 'mission_a_id')::uuid;
  v_b := (p ->> 'mission_b_id')::uuid;
  if v_a = v_b then perform public._err('invalid_pair'); end if;
  update public.missions set mission_type = 'duo' where id in (v_a, v_b);
  begin
    if p ? 'id' and nullif(p ->> 'id', '') is not null then
      update public.duo_mission_pairs set title = p ->> 'title', mission_a_id = v_a, mission_b_id = v_b,
        bonus_xp = coalesce((p ->> 'bonus_xp')::int, bonus_xp),
        is_active = coalesce((p ->> 'is_active')::boolean, is_active)
      where id = (p ->> 'id')::uuid returning id into v_id;
    else
      insert into public.duo_mission_pairs (title, mission_a_id, mission_b_id, bonus_xp)
      values (p ->> 'title', v_a, v_b, coalesce((p ->> 'bonus_xp')::int, 50))
      returning id into v_id;
    end if;
  exception when unique_violation or check_violation or not_null_violation then
    perform public._err('invalid_pair');
  end;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Function privileges: internals are private; only the public API is exposed
-- ---------------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig, p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    if r.proname in (
      'ensure_profile', 'get_my_profile', 'create_game', 'join_game', 'leave_game', 'kick_participant',
      'set_ready', 'heartbeat', 'update_settings', 'start_game', 'sync_game', 'next_round',
      'choose_round_mission', 'complete_mission', 'accuse', 'respond_accusation', 'cancel_accusation',
      'end_game', 'get_game_state', 'get_wrapped', 'admin_list_missions', 'admin_upsert_mission',
      'admin_upsert_duo_pair', 'is_game_member', 'my_participant_ids'
    ) then
      execute format('grant execute on function %s to authenticated', r.sig);
    end if;
  end loop;
end $$;
