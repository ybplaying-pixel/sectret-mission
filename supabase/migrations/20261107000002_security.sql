-- Secret Mission: access control.
--
-- Principle: clients NEVER write tables directly. Every change goes through a
-- SECURITY DEFINER function that validates the caller. Direct reads are
-- limited (RLS + column grants) to data that cannot reveal a secret mission,
-- a round role or a duo relationship. Everything personal is served by
-- get_game_state(), which tailors the response to the caller.

-- Lock everything down first (Supabase grants broad defaults).
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

alter table public.profiles enable row level security;
alter table public.missions enable row level security;
alter table public.duo_mission_pairs enable row level security;
alter table public.games enable row level security;
alter table public.game_participants enable row level security;
alter table public.game_signals enable row level security;
alter table public.game_rounds enable row level security;
alter table public.round_roles enable row level security;
alter table public.game_duo_links enable row level security;
alter table public.mission_assignments enable row level security;
alter table public.mission_completions enable row level security;
alter table public.accusations enable row level security;
alter table public.xp_transactions enable row level security;
alter table public.achievements enable row level security;
alter table public.game_events enable row level security;
alter table public.rate_limits enable row level security;

-- ---------------------------------------------------------------------------
-- Membership helpers (SECURITY DEFINER avoids RLS recursion)
-- ---------------------------------------------------------------------------
create or replace function public.is_game_member(p_game uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.game_participants
    where game_id = p_game and user_id = auth.uid()
  )
$$;

create or replace function public.my_participant_ids()
returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from public.game_participants where user_id = auth.uid()
$$;

revoke all on function public.is_game_member(uuid) from public, anon;
revoke all on function public.my_participant_ids() from public, anon;
grant execute on function public.is_game_member(uuid) to authenticated;
grant execute on function public.my_participant_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- Read policies (authenticated only; anon gets nothing)
-- ---------------------------------------------------------------------------

-- profiles: own row only
grant select (id, display_name, lifetime_xp, games_played, created_at) on public.profiles to authenticated;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());

-- games: members can read game metadata/settings (no secrets live here)
grant select on public.games to authenticated;
create policy games_select_member on public.games
  for select to authenticated using (public.is_game_member(id));

-- participants: members can see who is in the game, but not XP or accusation
-- counters (those come from get_game_state, which hides others' XP while playing)
grant select (id, game_id, display_name, is_host, is_ready, status, joined_at, last_seen_at)
  on public.game_participants to authenticated;
create policy participants_select_member on public.game_participants
  for select to authenticated using (public.is_game_member(game_id));

-- signals: members only; used for Realtime change notifications
grant select on public.game_signals to authenticated;
create policy signals_select_member on public.game_signals
  for select to authenticated using (public.is_game_member(game_id));

-- rounds: public round metadata (no roles in this table)
grant select on public.game_rounds to authenticated;
create policy rounds_select_member on public.game_rounds
  for select to authenticated using (public.is_game_member(game_id));

-- round roles: your own role while the round is active; everyone's after it is resolved
grant select (round_id, participant_id, role) on public.round_roles to authenticated;
create policy round_roles_select on public.round_roles
  for select to authenticated using (
    participant_id in (select public.my_participant_ids())
    or exists (
      select 1 from public.game_rounds r
      where r.id = round_id and r.status = 'resolved' and public.is_game_member(r.game_id)
    )
  );

-- mission assignments: own assignments; others' only after the game has ended.
-- duo_link_id is never granted directly (duo relationships only via get_wrapped).
grant select (id, game_id, participant_id, mission_id, round_id, source, status, sequence,
              assigned_at, completed_at, discovered_at)
  on public.mission_assignments to authenticated;
create policy assignments_select on public.mission_assignments
  for select to authenticated using (
    participant_id in (select public.my_participant_ids())
    or exists (
      select 1 from public.games g
      where g.id = game_id and g.status = 'ended' and public.is_game_member(g.id)
    )
  );

-- missions: players may read the text of missions they are allowed to see an
-- assignment for. mission_type / is_quick / is_active are not granted, so a
-- player cannot tell whether their mission is half of a duo.
grant select (id, title, description, difficulty, category, xp_reward, instructions, completion_criteria)
  on public.missions to authenticated;
create policy missions_select_visible on public.missions
  for select to authenticated using (
    exists (select 1 from public.mission_assignments a where a.mission_id = missions.id)
  );
-- (the subquery above is itself filtered by assignments_select)

-- duo pairs + game duo links: no direct access at all (admin RPCs / get_wrapped)

-- completions: own, or everything after the game ended
grant select on public.mission_completions to authenticated;
create policy completions_select on public.mission_completions
  for select to authenticated using (
    participant_id in (select public.my_participant_ids())
    or exists (select 1 from public.games g where g.id = game_id and g.status = 'ended'
               and public.is_game_member(g.id))
  );

-- accusations: the accuser and the accused can see it; everyone after the end
grant select (id, game_id, round_id, accuser_id, accused_id, status, created_at, resolved_at)
  on public.accusations to authenticated;
create policy accusations_select on public.accusations
  for select to authenticated using (
    accuser_id in (select public.my_participant_ids())
    -- quick-round votes stay hidden from the accused until the round resolves
    or (accused_id in (select public.my_participant_ids())
        and (round_id is null or status <> 'pending'))
    or exists (select 1 from public.games g where g.id = game_id and g.status = 'ended'
               and public.is_game_member(g.id))
  );

-- XP ledger: own entries; all after the end
grant select on public.xp_transactions to authenticated;
create policy xp_select on public.xp_transactions
  for select to authenticated using (
    participant_id in (select public.my_participant_ids())
    or exists (select 1 from public.games g where g.id = game_id and g.status = 'ended'
               and public.is_game_member(g.id))
  );

-- achievements: members of the game
grant select on public.achievements to authenticated;
create policy achievements_select on public.achievements
  for select to authenticated using (public.is_game_member(game_id));

-- events: public -> members; private -> that participant; after_end -> members once ended
grant select on public.game_events to authenticated;
create policy events_select on public.game_events
  for select to authenticated using (
    (visibility = 'public' and public.is_game_member(game_id))
    or (visibility = 'private' and participant_id in (select public.my_participant_ids()))
    or (visibility = 'after_end' and exists (
          select 1 from public.games g where g.id = game_id and g.status = 'ended'
          and public.is_game_member(g.id)))
  );

-- rate_limits: no client access.

-- Realtime: only the signal table is published (it never carries secrets).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.game_signals;
  end if;
end $$;
