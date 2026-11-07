-- Secret Mission: core schema.
-- All gameplay mutations happen through SECURITY DEFINER functions (see
-- 20261107000003_game_logic.sql). Clients get read access only to rows and
-- columns that can never reveal a secret (see 20261107000002_security.sql).

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.game_status as enum ('lobby', 'active', 'ended');
create type public.game_mode as enum ('party', 'quick');
create type public.participant_status as enum ('active', 'left', 'kicked');
create type public.mission_difficulty as enum ('easy', 'medium', 'hard');
create type public.mission_category as enum (
  'social', 'physical', 'conversation', 'humor', 'deception', 'group', 'creative'
);
create type public.mission_type as enum ('solo', 'duo');
create type public.assignment_status as enum ('active', 'completed', 'discovered', 'expired');
create type public.assignment_source as enum ('start', 'completion', 'discovery', 'round');
create type public.accusation_status as enum ('pending', 'correct', 'incorrect', 'cancelled', 'expired');
create type public.round_status as enum ('active', 'resolved');
create type public.round_role as enum ('holder', 'decoy', 'none');
create type public.event_visibility as enum ('public', 'private', 'after_end');

-- ---------------------------------------------------------------------------
-- Profiles: one per (anonymous) Supabase auth user. Persistent identity.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Agent' check (char_length(display_name) between 1 and 24),
  is_admin boolean not null default false,
  lifetime_xp integer not null default 0 check (lifetime_xp >= 0),
  games_played integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Mission catalogue
-- ---------------------------------------------------------------------------
create table public.missions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 80),
  description text not null check (char_length(description) between 5 and 400),
  difficulty public.mission_difficulty not null default 'medium',
  category public.mission_category not null,
  mission_type public.mission_type not null default 'solo',
  xp_reward integer not null default 100 check (xp_reward between 0 and 1000),
  is_active boolean not null default true,
  is_quick boolean not null default false,       -- suitable for short "Quick round" mode
  instructions text,
  completion_criteria text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index missions_active_idx on public.missions (is_active, mission_type, category);

-- Duo missions: two linked missions (role A / role B). Partners never learn
-- of each other until the Wrapped reveal.
create table public.duo_mission_pairs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  mission_a_id uuid not null unique references public.missions (id) on delete restrict,
  mission_b_id uuid not null unique references public.missions (id) on delete restrict,
  bonus_xp integer not null default 50 check (bonus_xp between 0 and 1000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (mission_a_id <> mission_b_id)
);

-- ---------------------------------------------------------------------------
-- Games
-- ---------------------------------------------------------------------------
create table public.games (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z2-9]{6}$'),
  title text not null default 'Secret Mission' check (char_length(title) between 1 and 40),
  mode public.game_mode not null default 'party',
  status public.game_status not null default 'lobby',
  created_by uuid not null references public.profiles (id),

  -- settings
  missions_per_player integer not null default 3 check (missions_per_player between 1 and 10),
  categories public.mission_category[] not null default
    array['social','physical','conversation','humor','deception','group','creative']::public.mission_category[],
  duo_enabled boolean not null default true,
  host_wants_duo boolean not null default false,
  reassign_on_discovery boolean not null default true,
  duration_minutes integer check (duration_minutes is null or duration_minutes between 5 and 1440),
  test_mode boolean not null default false,
  difficulty_filter public.mission_difficulty,     -- null = any (always ignored in test mode)
  round_minutes integer not null default 10 check (round_minutes between 1 and 60),
  drinks_enabled boolean not null default true,

  started_at timestamptz,
  ends_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index games_status_idx on public.games (status);

create table public.game_participants (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  is_host boolean not null default false,
  is_ready boolean not null default false,
  status public.participant_status not null default 'active',
  xp integer not null default 0 check (xp >= 0),
  accusations_left integer not null default 2 check (accusations_left between 0 and 2),
  last_accusation_at timestamptz,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (game_id, user_id)
);
create index game_participants_game_idx on public.game_participants (game_id, status);
create index game_participants_user_idx on public.game_participants (user_id);
-- at most one host per game
create unique index game_participants_one_host on public.game_participants (game_id) where is_host;

-- Lightweight change signal per game. Clients subscribe to this table via
-- Realtime (it contains no secrets) and refetch their personal state.
create table public.game_signals (
  game_id uuid primary key references public.games (id) on delete cascade,
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Quick-round mode (small groups): rounds and secret per-round roles
-- ---------------------------------------------------------------------------
create table public.game_rounds (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  round_number integer not null check (round_number > 0),
  status public.round_status not null default 'active',
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  resolved_at timestamptz,
  outcome jsonb,                    -- public result lines, written at resolution
  unique (game_id, round_number)
);
create unique index game_rounds_one_active on public.game_rounds (game_id) where status = 'active';

create table public.round_roles (
  round_id uuid not null references public.game_rounds (id) on delete cascade,
  participant_id uuid not null references public.game_participants (id) on delete cascade,
  role public.round_role not null default 'none',
  offered_mission_ids uuid[] not null default '{}',
  primary key (round_id, participant_id)
);

-- ---------------------------------------------------------------------------
-- Duo links inside a game (secret until the end)
-- ---------------------------------------------------------------------------
create table public.game_duo_links (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  pair_id uuid not null references public.duo_mission_pairs (id),
  participant_a_id uuid not null references public.game_participants (id) on delete cascade,
  participant_b_id uuid not null references public.game_participants (id) on delete cascade,
  bonus_awarded boolean not null default false,
  created_at timestamptz not null default now(),
  unique (game_id, pair_id),
  check (participant_a_id <> participant_b_id)
);

-- ---------------------------------------------------------------------------
-- Mission assignments
-- ---------------------------------------------------------------------------
create table public.mission_assignments (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  participant_id uuid not null references public.game_participants (id) on delete cascade,
  mission_id uuid not null references public.missions (id),
  duo_link_id uuid references public.game_duo_links (id) on delete cascade,
  round_id uuid references public.game_rounds (id) on delete cascade,
  source public.assignment_source not null,
  status public.assignment_status not null default 'active',
  sequence integer not null default 1,
  assigned_at timestamptz not null default now(),
  completed_at timestamptz,
  discovered_at timestamptz
);
create index mission_assignments_participant_idx on public.mission_assignments (participant_id, status);
create index mission_assignments_game_idx on public.mission_assignments (game_id);
-- A player has at most one active mission at a time.
create unique index mission_assignments_one_active
  on public.mission_assignments (participant_id) where status = 'active';
-- In party mode, an individual mission is never given to two players in one game.
create unique index mission_assignments_unique_mission_per_game
  on public.mission_assignments (game_id, mission_id) where round_id is null;

create table public.mission_completions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null unique references public.mission_assignments (id) on delete cascade,
  game_id uuid not null references public.games (id) on delete cascade,
  participant_id uuid not null references public.game_participants (id) on delete cascade,
  xp_awarded integer not null default 0,
  completed_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Accusations
-- ---------------------------------------------------------------------------
create table public.accusations (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  round_id uuid references public.game_rounds (id) on delete cascade,
  accuser_id uuid not null references public.game_participants (id) on delete cascade,
  accused_id uuid not null references public.game_participants (id) on delete cascade,
  assignment_id uuid references public.mission_assignments (id) on delete set null,
  status public.accusation_status not null default 'pending',
  hit_decoy boolean not null default false,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (accuser_id <> accused_id)
);
create index accusations_game_idx on public.accusations (game_id, status);
create index accusations_accused_idx on public.accusations (accused_id, status);
-- one open accusation per accuser at a time (party mode)
create unique index accusations_one_pending_per_accuser
  on public.accusations (accuser_id) where status = 'pending' and round_id is null;
-- one vote per player per round (quick mode)
create unique index accusations_one_vote_per_round
  on public.accusations (round_id, accuser_id) where round_id is not null;

-- ---------------------------------------------------------------------------
-- XP ledger. The unique key makes double rewards impossible.
-- ---------------------------------------------------------------------------
create table public.xp_transactions (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  participant_id uuid not null references public.game_participants (id) on delete cascade,
  amount integer not null check (amount > 0),
  reason text not null check (reason in (
    'mission_completed', 'duo_bonus', 'accusation_correct',
    'round_escape', 'round_decoy', 'round_calm'
  )),
  ref_id uuid not null,
  created_at timestamptz not null default now(),
  unique (participant_id, reason, ref_id)
);
create index xp_transactions_participant_idx on public.xp_transactions (participant_id, created_at);

-- ---------------------------------------------------------------------------
-- Achievements (awarded when a game ends)
-- ---------------------------------------------------------------------------
create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  participant_id uuid not null references public.game_participants (id) on delete cascade,
  code text not null,
  title text not null,
  description text not null,
  awarded_at timestamptz not null default now(),
  unique (participant_id, code)
);

-- ---------------------------------------------------------------------------
-- Event log (logbook + Wrapped storytelling)
-- ---------------------------------------------------------------------------
create table public.game_events (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games (id) on delete cascade,
  participant_id uuid references public.game_participants (id) on delete cascade,
  visibility public.event_visibility not null,
  type text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index game_events_game_idx on public.game_events (game_id, created_at);

-- Simple per-user rate-limit ledger.
create table public.rate_limits (
  user_id uuid not null references public.profiles (id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);
create index rate_limits_idx on public.rate_limits (user_id, action, created_at);

-- updated_at triggers
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger missions_touch before update on public.missions
  for each row execute function public.touch_updated_at();
create trigger games_touch before update on public.games
  for each row execute function public.touch_updated_at();
