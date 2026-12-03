-- Every accusation carries a written guess, in every game mode.
-- The accuser types what they think the other player's mission is; the accused reads it
-- and answers honestly: yes, that's my mission, or no.
--   Party mode:   answered right away; a "yes" reveals the mission and earns 75 XP.
--   Quick rounds: answered during the round; only a confirmed guess on the agent catches them.
--                 Unanswered accusations expire when the round ends.
-- Run this whole file once in the Supabase SQL Editor on an existing project.

alter table public.accusations add column if not exists guess text;
alter table public.accusations drop constraint if exists accusations_guess_len;
alter table public.accusations add constraint accusations_guess_len
  check (guess is null or char_length(guess) between 1 and 200);
grant select (guess) on public.accusations to authenticated;

-- The accused now sees quick-round accusations right away (they have to answer them).
drop policy if exists accusations_select on public.accusations;
create policy accusations_select on public.accusations
  for select to authenticated using (
    accuser_id in (select public.my_participant_ids())
    or accused_id in (select public.my_participant_ids())
    or exists (select 1 from public.games g where g.id = game_id and g.status = 'ended'
               and public.is_game_member(g.id))
  );

drop function if exists public.accuse(uuid, uuid);
drop function if exists public.accuse(uuid, uuid, text);
create function public.accuse(p_game uuid, p_accused uuid, p_guess text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_game public.games := public._lock_game(p_game);
  v_me public.game_participants := public._me(p_game);
  v_target public.game_participants;
  v_round public.game_rounds;
  v_id uuid;
  v_guess text := nullif(btrim(coalesce(p_guess, '')), '');
begin
  if v_game.status <> 'active' or (v_game.ends_at is not null and v_game.ends_at <= now()) then
    perform public._err('game_not_active');
  end if;
  select * into v_target from public.game_participants where id = p_accused and game_id = p_game;
  if not found then perform public._err('player_not_found'); end if;
  if v_target.id = v_me.id then perform public._err('cannot_accuse_self'); end if;
  if v_target.status <> 'active' then perform public._err('player_not_active'); end if;
  -- every accusation carries a written guess of the other player's mission
  if v_guess is null or char_length(v_guess) > 200 then perform public._err('invalid_guess'); end if;

  if v_game.mode = 'quick' then
    select * into v_round from public.game_rounds where game_id = p_game and status = 'active';
    if not found or v_round.ends_at <= now() then perform public._err('round_over'); end if;
    if exists (select 1 from public.accusations where round_id = v_round.id and accuser_id = v_me.id) then
      perform public._err('already_voted');
    end if;
    insert into public.accusations (game_id, round_id, accuser_id, accused_id, guess)
    values (p_game, v_round.id, v_me.id, v_target.id, v_guess) returning id into v_id;
    perform public._event(p_game, v_target.id, 'private', 'accused',
      jsonb_build_object('accusation_id', v_id, 'by', v_me.display_name, 'guess', v_guess, 'round', v_round.round_number));
    perform public._event(p_game, v_me.id, 'private', 'accusation_made',
      jsonb_build_object('accusation_id', v_id, 'target', v_target.display_name, 'guess', v_guess, 'round', v_round.round_number));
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

  insert into public.accusations (game_id, accuser_id, accused_id, guess)
  values (p_game, v_me.id, v_target.id, v_guess) returning id into v_id;
  update public.game_participants
     set accusations_left = accusations_left - 1, last_accusation_at = now()
   where id = v_me.id;

  perform public._event(p_game, v_target.id, 'private', 'accused',
    jsonb_build_object('accusation_id', v_id, 'by', v_me.display_name, 'guess', v_guess));
  perform public._event(p_game, v_me.id, 'private', 'accusation_made',
    jsonb_build_object('accusation_id', v_id, 'target', v_target.display_name, 'guess', v_guess));
  perform public._bump(p_game);
  return jsonb_build_object('accusation_id', v_id);
end $$;

revoke all on function public.accuse(uuid, uuid, text) from public, anon;
grant execute on function public.accuse(uuid, uuid, text) to authenticated;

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
  v_round public.game_rounds;
begin
  select * into v_acc from public.accusations where id = p_accusation;
  if not found then perform public._err('accusation_not_found'); end if;
  v_game := public._lock_game(v_acc.game_id);
  v_me := public._me(v_acc.game_id);
  select * into v_acc from public.accusations where id = p_accusation for update;

  if v_acc.accused_id <> v_me.id then perform public._err('not_your_accusation'); end if;
  if v_acc.status <> 'pending' then perform public._err('accusation_closed'); end if;
  if v_game.status <> 'active' then perform public._err('game_not_active'); end if;
  select * into v_accuser from public.game_participants where id = v_acc.accuser_id;

  -- quick rounds: the accused answers during the round; XP and the catch are settled when it ends
  if v_acc.round_id is not null then
    select * into v_round from public.game_rounds where id = v_acc.round_id;
    if v_round.status <> 'active' or v_round.ends_at <= now() then perform public._err('round_over'); end if;
    if p_correct then
      select * into v_a from public.mission_assignments
       where round_id = v_round.id and participant_id = v_me.id;
      if not found then perform public._err('no_active_mission'); end if;
      select * into v_mission from public.missions where id = v_a.mission_id;
      update public.accusations set status = 'correct', assignment_id = v_a.id, resolved_at = now()
       where id = v_acc.id;
      perform public._event(v_game.id, v_accuser.id, 'private', 'accusation_correct',
        jsonb_build_object('accusation_id', v_acc.id, 'target', v_me.display_name,
                           'title', v_mission.title, 'description', v_mission.description, 'xp', 75,
                           'round', v_round.round_number));
      perform public._event(v_game.id, v_me.id, 'private', 'mission_discovered',
        jsonb_build_object('accusation_id', v_acc.id, 'by', v_accuser.display_name, 'title', v_mission.title));
    else
      update public.accusations set status = 'incorrect', resolved_at = now() where id = v_acc.id;
      perform public._event(v_game.id, v_accuser.id, 'private', 'accusation_incorrect',
        jsonb_build_object('accusation_id', v_acc.id, 'target', v_me.display_name));
      perform public._event(v_game.id, v_me.id, 'private', 'accusation_survived',
        jsonb_build_object('accusation_id', v_acc.id, 'by', v_accuser.display_name));
    end if;
    perform public._bump(v_game.id);
    return jsonb_build_object('status', case when p_correct then 'correct' else 'incorrect' end);
  end if;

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
      jsonb_build_object('accuser', v_accuser.display_name, 'accused', v_me.display_name, 'title', v_mission.title,
                         'guess', v_acc.guess));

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

  -- Accusations were answered during the round by the accused ("is this my mission?").
  -- Unanswered ones expire; only a confirmed guess on the agent counts as a catch.
  update public.accusations a
     set status = case when a.status = 'pending' then 'expired'::public.accusation_status else a.status end,
         hit_decoy = (v_has_decoy and a.accused_id = v_decoy.id and a.status <> 'correct'),
         resolved_at = coalesce(a.resolved_at, now())
   where a.round_id = p_round;

  select count(*) into v_vote_count from public.accusations where round_id = p_round;
  v_caught := v_has_holder and exists (select 1 from public.accusations
                                         where round_id = p_round and status = 'correct' and accused_id = v_holder.id);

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
    select a.id, a.hit_decoy, a.status, acc.display_name as accuser_name, tgt.display_name as accused_name
      from public.accusations a
      join public.game_participants acc on acc.id = a.accuser_id
      join public.game_participants tgt on tgt.id = a.accused_id
     where a.round_id = p_round and a.status in ('incorrect', 'expired')
     order by a.created_at
  loop
    if v_vote.status = 'expired' and not v_vote.hit_decoy then
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('kind', 'info',
        'text', v_vote.accused_name || ' never answered ' || v_vote.accuser_name || '''s accusation.'));
    elsif v_vote.hit_decoy then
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
        'my_accusation', (select jsonb_build_object('id', a.id, 'accused_id', a.accused_id, 'status', a.status, 'guess', a.guess)
                            from public.accusations a where a.round_id = v_round.id and a.accuser_id = v_me.id),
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
      select jsonb_agg(jsonb_build_object('id', a.id, 'by', acc.display_name, 'guess', a.guess, 'round_id', a.round_id, 'created_at', a.created_at)
             order by a.created_at)
        from public.accusations a join public.game_participants acc on acc.id = a.accuser_id
       where a.accused_id = v_me.id and a.status = 'pending'
         and (a.round_id is null or exists (select 1 from public.game_rounds r
                                             where r.id = a.round_id and r.status = 'active'))), '[]'),
    'my_accusations', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'accused_id', a.accused_id, 'accused', tgt.display_name, 'status', a.status, 'guess', a.guess,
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
               'status', a.status, 'guess', a.guess, 'hit_decoy', a.hit_decoy, 'created_at', a.created_at,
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
