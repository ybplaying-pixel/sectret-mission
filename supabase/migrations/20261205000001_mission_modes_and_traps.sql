-- Mission pools per game mode, mission clean-up, and two party-mode traps.
--
-- 1. Every mission says which modes it fits: for_party (Party mode) and is_quick
--    (Quick rounds); a mission may fit both. Party mode now draws only party missions.
-- 2. Mission list reviewed: weak missions retired (is_active = false), some rewritten.
-- 3. Traps (Party mode, from 5 players, at most one of each per game):
--    bait    - a real-looking mission; the real goal is to be accused on it. When the
--              bait confirms a correct guess, they score; the accuser seems to score too,
--              but that XP is taken back at the end and the trick shows in the reveal.
--    suspect - no mission at all; any accusation against them makes them score.
-- Run this whole file once in the Supabase SQL Editor on an existing project.

-- ---------------------------------------------------------------- schema
alter table public.missions add column if not exists for_party boolean not null default true;
alter table public.mission_assignments add column if not exists twist text;
alter table public.mission_assignments drop constraint if exists mission_assignments_twist_check;
alter table public.mission_assignments add constraint mission_assignments_twist_check
  check (twist is null or twist in ('bait', 'suspect'));
alter table public.accusations add column if not exists fooled boolean not null default false;

alter table public.xp_transactions drop constraint if exists xp_transactions_amount_check;
alter table public.xp_transactions add constraint xp_transactions_amount_check check (amount <> 0);
alter table public.xp_transactions drop constraint if exists xp_transactions_reason_check;
alter table public.xp_transactions add constraint xp_transactions_reason_check check (reason in (
  'mission_completed', 'duo_bonus', 'accusation_correct',
  'round_escape', 'round_decoy', 'round_calm', 'trap_sprung', 'trap_reversal'));

-- quick-round missions were never meant for a whole evening
update public.missions set for_party = false where is_quick and mission_type = 'solo';

-- ---------------------------------------------------------------- mission review
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'The Echo';
update public.missions set for_party = true, is_quick = false, updated_at = now() where title = 'Fake Expert';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Seat Swap';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'The Toastmaster';
update public.missions set for_party = true, is_quick = false, updated_at = now() where title = 'Secret Handshake';
update public.missions set is_active = false, updated_at = now() where title = 'Word Smuggler';
update public.missions set is_active = false, updated_at = now() where title = 'The Compliment Chain';
update public.missions set is_active = false, updated_at = now() where title = 'Phone Free';
update public.missions set is_active = false, updated_at = now() where title = 'The Weather Report';
update public.missions set for_party = true, is_quick = false, updated_at = now() where title = 'Nickname Factory';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Copycat';
update public.missions set is_active = false, updated_at = now() where title = 'The Fan Club';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Hidden Talent';
update public.missions set is_active = false, updated_at = now() where title = 'Snack Courier';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'The Debate Starter';
update public.missions set for_party = true, is_quick = true, updated_at = now() where title = 'Fake Memory';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Slow Clap';
update public.missions set is_active = false, updated_at = now() where title = 'The Interviewer';
update public.missions set is_active = false, updated_at = now() where title = 'Movie Pitch';
update public.missions set is_active = false, updated_at = now() where title = 'Musical Chairs';
update public.missions set is_active = false, updated_at = now() where title = 'The Rhymer';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Accent Moment';
update public.missions set is_active = false, updated_at = now() where title = 'Secret Favourite';
update public.missions set for_party = true, is_quick = true, updated_at = now() where title = 'The Wink';
update public.missions set for_party = true, is_quick = true, updated_at = now() where title = 'Quote Master';
update public.missions set is_active = false, updated_at = now() where title = 'The Hug Collector';
update public.missions set for_party = true, is_quick = false, updated_at = now() where title = 'Rumour Mill';
update public.missions set is_active = false, updated_at = now() where title = 'Group Photo';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Story Time';
update public.missions set for_party = true, is_quick = true, updated_at = now() where title = 'The Bet';
update public.missions set for_party = true, is_quick = false, updated_at = now() where title = 'Air Instrument';
update public.missions set for_party = true, is_quick = false, updated_at = now() where title = 'Dance Break';
update public.missions set for_party = true, is_quick = false, updated_at = now() where title = 'Tour Guide';
update public.missions set for_party = true, is_quick = true, updated_at = now() where title = 'Opposite Day';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Name Drop';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'High Five Streak';
update public.missions set for_party = true, is_quick = true, updated_at = now() where title = 'The Poet';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Glass Half Full';
update public.missions set for_party = true, is_quick = true, updated_at = now() where title = 'The Pause';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'The Lookalike';
update public.missions set is_active = false, updated_at = now() where title = 'Teach Me';
update public.missions set is_active = false, updated_at = now() where title = 'Undercover Waiter';
update public.missions set is_active = false, updated_at = now() where title = 'Mystery Object';
update public.missions set is_active = false, updated_at = now() where title = 'The Laugh Track';
update public.missions set is_active = false, updated_at = now() where title = 'Lucky Number';
update public.missions set for_party = true, is_quick = false, updated_at = now() where title = 'The Switch';
update public.missions set for_party = true, is_quick = true, updated_at = now() where title = 'Unanimous';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Personal Hype';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'The Riddle';
update public.missions set for_party = true, is_quick = true, updated_at = now() where title = 'Plot Twist';
update public.missions set for_party = true, is_quick = true, updated_at = now() where title = 'Volume Control';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'The Thumb War';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Theme Song';
update public.missions set is_active = false, updated_at = now() where title = 'Three Truths';
update public.missions set is_active = false, updated_at = now() where title = 'Cheers!';
update public.missions set is_active = false, updated_at = now() where title = 'Phone Check';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Holiday Talk';
update public.missions set is_active = false, updated_at = now() where title = 'Compliment Me';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Stand Up';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Say My Name';
update public.missions set is_active = false, updated_at = now() where title = 'Agree With Me';
update public.missions set is_active = false, updated_at = now() where title = 'The Question';
update public.missions set is_active = false, updated_at = now() where title = 'Laugh Out Loud';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Touch the Face';
update public.missions set is_active = false, updated_at = now() where title = 'Food Talk';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Number Please';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Drink Up';
update public.missions set is_active = false, updated_at = now() where title = 'Hands Up';
update public.missions set is_active = false, updated_at = now() where title = 'Name an Animal';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Hidden Word';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Seat Thief';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Sing Along';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'The Fake Fact';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Copy That';
update public.missions set is_active = false, updated_at = now() where title = 'Story Swap';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Bad Joke';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'The Debate';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Spell It';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Accent Swap';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Table Drum';
update public.missions set is_active = false, updated_at = now() where title = 'The Whisper';
update public.missions set is_active = false, updated_at = now() where title = 'Opinion Flip';
update public.missions set is_active = false, updated_at = now() where title = 'Guess Who';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'High Five';
update public.missions set for_party = false, is_quick = true, updated_at = now() where title = 'Word Planter';
update public.missions set for_party = true, is_quick = false, updated_at = now() where title = 'Lighthouse Keeper';
update public.missions set is_active = false, updated_at = now() where title = 'The Matchmaker';
update public.missions set is_active = false, updated_at = now() where title = 'Generous Hands';
update public.missions set is_active = false, updated_at = now() where title = 'The Storyteller';
update public.missions set is_active = false, updated_at = now() where title = 'The Travel Agent';
update public.missions set for_party = true, is_quick = false, updated_at = now() where title = 'The Collector';
update public.missions set for_party = true, is_quick = false, updated_at = now() where title = 'The Giver';
update public.missions set is_active = false, updated_at = now() where title = 'The Choir';
update public.missions set is_active = false, updated_at = now() where title = 'The Hummer';
update public.missions set is_active = false, updated_at = now() where title = 'The Photographer';
update public.missions set is_active = false, updated_at = now() where title = 'Camera Happy';
update public.missions set is_active = false, updated_at = now() where title = 'The Pollster';
update public.missions set is_active = false, updated_at = now() where title = 'Question Master';
update public.missions set is_active = false, updated_at = now() where title = 'The Fan';
update public.missions set is_active = false, updated_at = now() where title = 'The Critic';

-- rewritten missions
update public.missions set description = 'Get someone to repeat a sentence you said, word for word, this round.',
  difficulty = 'medium', xp_reward = 100 where title = 'The Echo';
update public.missions set description = 'All evening, act as if you have a surprisingly detailed hobby you do not actually have, and keep it up with the whole group. Nobody may suspect it is made up.',
  completion_criteria = null where title = 'Fake Expert';
update public.missions set description = 'Get five high fives from at least two different people.' where title = 'High Five Streak';
update public.missions set description = 'Tell a story that sounds true but ends with an absurd twist, and keep insisting it really happened until someone believes you.' where title = 'Plot Twist';

-- duo "Pass the Parcel": both partners now get the same mission
update public.missions set title = 'Secret Swap', difficulty = 'hard', xp_reward = 150,
  description = 'Somewhere in this group is your secret partner. Tonight, swap an object with them without anyone noticing.'
 where title in ('The Collector', 'The Giver') and mission_type = 'duo';
update public.duo_mission_pairs set title = 'Secret Swap' where title = 'Pass the Parcel';

-- "Word Planter" also as a solo quick-round mission (the duo half stays in party mode)
insert into public.missions (title, description, difficulty, category, mission_type, xp_reward, is_quick, for_party)
select 'Plant the Word', 'Get someone to say the word "lighthouse" this round.', 'medium', 'conversation', 'solo', 100, true, false
 where not exists (select 1 from public.missions where title = 'Plant the Word');

-- duo pairs with a retired half are retired too
update public.duo_mission_pairs dp set is_active = false
 where exists (select 1 from public.missions m where m.id in (dp.mission_a_id, dp.mission_b_id) and not m.is_active);

-- the suspect's "mission": never drawn from the pool
insert into public.missions (title, description, difficulty, category, mission_type, xp_reward, is_active, is_quick, for_party)
select 'The Suspect', 'You have no real mission. Act just suspicious enough that someone accuses you. The moment someone does, you score.',
       'hard', 'deception', 'solo', 150, false, false, false
 where not exists (select 1 from public.missions where title = 'The Suspect');

create or replace function public._suspect_mission() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.missions where title = 'The Suspect' and not is_active order by created_at limit 1
$$;
revoke all on function public._suspect_mission() from public, anon, authenticated;

-- ---------------------------------------------------------------- XP taken back
create or replace function public._unaward(
  p_game uuid, p_participant uuid, p_amount int, p_reason text, p_ref uuid
) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_amount <= 0 then return false; end if;
  insert into public.xp_transactions (game_id, participant_id, amount, reason, ref_id)
  values (p_game, p_participant, -p_amount, p_reason, p_ref)
  on conflict (participant_id, reason, ref_id) do nothing
  returning id into v_id;
  if v_id is null then return false; end if;
  update public.game_participants set xp = xp - p_amount where id = p_participant;
  update public.profiles p set lifetime_xp = greatest(0, lifetime_xp - p_amount)
    from public.game_participants gp
   where gp.id = p_participant and p.id = gp.user_id;
  return true;
end $$;
revoke all on function public._unaward(uuid, uuid, int, text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- springing a trap
create or replace function public._spring_trap(
  p_game public.games, p_me public.game_participants, p_accuser public.game_participants,
  p_acc public.accusations, p_a public.mission_assignments
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_mission public.missions;
  v_xp int := 150;
  v_next uuid;
begin
  select * into v_mission from public.missions where id = p_a.mission_id;
  update public.mission_assignments set status = 'completed', completed_at = now() where id = p_a.id;
  perform public._award(p_game.id, p_me.id, v_xp, 'trap_sprung', p_a.id);
  insert into public.mission_completions (assignment_id, game_id, participant_id, xp_awarded)
  values (p_a.id, p_game.id, p_me.id, v_xp);

  if p_a.twist = 'bait' then
    -- to the accuser this looks exactly like a real catch, until the reveal
    update public.accusations set status = 'correct', assignment_id = p_a.id, fooled = true, resolved_at = now()
     where id = p_acc.id;
    perform public._award(p_game.id, p_accuser.id, 75, 'accusation_correct', p_acc.id);
    perform public._event(p_game.id, p_accuser.id, 'private', 'accusation_correct',
      jsonb_build_object('accusation_id', p_acc.id, 'target', p_me.display_name,
                         'title', v_mission.title, 'description', v_mission.description, 'xp', 75));
  else
    update public.accusations set status = 'incorrect', fooled = true, resolved_at = now() where id = p_acc.id;
    perform public._event(p_game.id, p_accuser.id, 'private', 'accusation_incorrect',
      jsonb_build_object('accusation_id', p_acc.id, 'target', p_me.display_name));
  end if;

  perform public._event(p_game.id, p_me.id, 'private', 'trap_sprung',
    jsonb_build_object('accusation_id', p_acc.id, 'by', p_accuser.display_name, 'twist', p_a.twist, 'xp', v_xp));
  perform public._event(p_game.id, null, 'after_end', 'trap_sprung',
    jsonb_build_object('accuser', p_accuser.display_name, 'accused', p_me.display_name, 'twist', p_a.twist,
                       'title', v_mission.title, 'guess', p_acc.guess));

  v_next := public._maybe_next_mission(p_game, p_me.id, 'completion');
  perform public._bump(p_game.id);
  return jsonb_build_object('status', case when p_a.twist = 'bait' then 'correct' else 'incorrect' end,
                            'next_assignment_id', v_next);
end $$;
revoke all on function public._spring_trap(public.games, public.game_participants, public.game_participants,
  public.accusations, public.mission_assignments) from public, anon, authenticated;

-- ---------------------------------------------------------------- updated game logic
create or replace function public._pick_party_mission(p_game public.games) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select m.id into v_id from public.missions m
   where m.is_active and m.for_party and m.mission_type = 'solo'
     and m.category = any (p_game.categories)
     and (p_game.test_mode or p_game.difficulty_filter is null or m.difficulty = p_game.difficulty_filter)
     and not exists (select 1 from public.mission_assignments a
                      where a.game_id = p_game.id and a.mission_id = m.id and a.round_id is null)
   order by random() limit 1;
  if v_id is null then
    -- fall back to any unused party mission outside the chosen categories
    select m.id into v_id from public.missions m
     where m.is_active and m.for_party and m.mission_type = 'solo'
       and not exists (select 1 from public.mission_assignments a
                        where a.game_id = p_game.id and a.mission_id = m.id and a.round_id is null)
     order by random() limit 1;
  end if;
  return v_id;
end $$;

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
  v_aid uuid;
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

    -- Traps, from 5 players: sometimes one player gets a bait mission (a real-looking
    -- mission they want to be caught on) and sometimes one is the suspect (no mission;
    -- they win when someone accuses them). At most one of each per game.
    if v_n >= 5 and coalesce(array_length(v_queue, 1), 0) >= 2 and random() < 0.5 then
      v_mission := public._pick_party_mission(v_game);
      if v_mission is not null then
        v_aid := public._assign(p_game, v_queue[1], v_mission, 'start');
        update public.mission_assignments set twist = 'bait' where id = v_aid;
        v_queue := v_queue[2:];
      end if;
    end if;
    if v_n >= 5 and coalesce(array_length(v_queue, 1), 0) >= 2 and random() < 0.5 then
      v_aid := public._assign(p_game, v_queue[1], public._suspect_mission(), 'start');
      update public.mission_assignments set twist = 'suspect' where id = v_aid;
      v_queue := v_queue[2:];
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
  -- a bait or suspect mission only succeeds through an accusation
  if v_a.twist is not null then perform public._err('trap_mission'); end if;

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

create or replace function public._end_game(p_game public.games) returns void
language plpgsql security definer set search_path = public as $$
declare v_round uuid; v_acc record;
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

  -- whoever "caught" a bait player was fooled: the XP they got for it is taken back now
  for v_acc in
    select a.id, a.accuser_id from public.accusations a
     where a.game_id = p_game.id and a.fooled and a.status = 'correct'
  loop
    perform public._unaward(p_game.id, v_acc.accuser_id, 75, 'trap_reversal', v_acc.id);
  end loop;

  perform public._award_achievements(p_game.id);
  perform public._event(p_game.id, null, 'public', 'game_ended', '{}');
  perform public._bump(p_game.id);
end $$;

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

  -- party-mode traps: the suspect wins on any accusation, the bait when they confirm the guess
  select * into v_a from public.mission_assignments
   where participant_id = v_me.id and status = 'active' and round_id is null and twist is not null;
  if found and (v_a.twist = 'suspect' or p_correct) then
    return public._spring_trap(v_game, v_me, v_accuser, v_acc, v_a);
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
      'assigned_at', v_a.assigned_at, 'source', v_a.source, 'sequence', v_a.sequence, 'twist', v_a.twist,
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
                   'category', m.category, 'status', a.status, 'source', a.source, 'twist', a.twist,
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
               'status', a.status, 'guess', a.guess, 'hit_decoy', a.hit_decoy, 'fooled', a.fooled, 'created_at', a.created_at,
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

-- admin screen: missions say which modes they fit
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
        for_party = coalesce((p ->> 'for_party')::boolean, for_party),
        instructions = nullif(p ->> 'instructions', ''),
        completion_criteria = nullif(p ->> 'completion_criteria', '')
      where id = (p ->> 'id')::uuid returning id into v_id;
      if v_id is null then perform public._err('mission_not_found'); end if;
    else
      insert into public.missions (title, description, difficulty, category, mission_type, xp_reward,
                                   is_active, is_quick, for_party, instructions, completion_criteria)
      values (p ->> 'title', p ->> 'description', (p ->> 'difficulty')::public.mission_difficulty,
              (p ->> 'category')::public.mission_category,
              coalesce((p ->> 'mission_type')::public.mission_type, 'solo'),
              coalesce((p ->> 'xp_reward')::int, 100), coalesce((p ->> 'is_active')::boolean, true),
              coalesce((p ->> 'is_quick')::boolean, false), coalesce((p ->> 'for_party')::boolean, true),
              nullif(p ->> 'instructions', ''), nullif(p ->> 'completion_criteria', ''))
      returning id into v_id;
    end if;
  exception
    when check_violation or not_null_violation or invalid_text_representation then
      perform public._err('invalid_mission');
  end;
  return v_id;
end $$;
