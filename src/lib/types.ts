export type GameStatus = "lobby" | "active" | "ended";
export type GameMode = "party" | "quick";
export type Difficulty = "easy" | "medium" | "hard";
export type Category =
  | "social" | "physical" | "conversation" | "humor" | "deception" | "group" | "creative";
export type AccusationStatus = "pending" | "correct" | "incorrect" | "cancelled" | "expired";
export type RoundRole = "holder" | "decoy" | "none";

export const ALL_CATEGORIES: Category[] = [
  "social", "conversation", "humor", "deception", "group", "physical", "creative",
];

export const CATEGORY_LABEL: Record<Category, string> = {
  social: "Social",
  physical: "Physical",
  conversation: "Conversation",
  humor: "Humor",
  deception: "Deception",
  group: "Group",
  creative: "Creative",
};

export interface GameInfo {
  id: string;
  code: string;
  title: string;
  mode: GameMode;
  status: GameStatus;
  missions_per_player: number;
  categories: Category[];
  duo_enabled: boolean;
  host_wants_duo: boolean;
  reassign_on_discovery: boolean;
  duration_minutes: number | null;
  test_mode: boolean;
  difficulty_filter: Difficulty | null;
  round_minutes: number;
  drinks_enabled: boolean;
  started_at: string | null;
  ends_at: string | null;
  ended_at: string | null;
  created_at: string;
}

export interface Me {
  participant_id: string;
  display_name: string;
  is_host: boolean;
  is_ready: boolean;
  status: "active" | "left" | "kicked";
  xp: number;
  accusations_left: number;
  last_accusation_at: string | null;
  completed: number;
  discovered: number;
  slots: number;
}

export interface Participant {
  id: string;
  display_name: string;
  is_host: boolean;
  is_ready: boolean;
  status: "active" | "left";
  is_me: boolean;
  online: boolean;
  xp: number | null;
}

export interface MyMission {
  assignment_id: string;
  title: string;
  description: string;
  instructions: string | null;
  completion_criteria: string | null;
  difficulty: Difficulty;
  category: Category;
  xp_reward: number;
  assigned_at: string;
  source: "start" | "completion" | "discovery" | "round";
  sequence: number;
  can_complete_at: string;
  /** Party-mode trap: bait (wants to be caught on this mission) or suspect (no real mission). */
  twist: "bait" | "suspect" | null;
}

export interface Offer {
  id: string;
  title: string;
  description: string;
  difficulty: Difficulty;
  xp_reward: number;
}

export interface RoundInfo {
  id: string;
  number: number;
  starts_at: string;
  ends_at: string;
  my_role: RoundRole;
  my_vote: string | null;
  my_accusation: { id: string; accused_id: string; status: AccusationStatus; guess: string | null } | null;
  completed: boolean;
  offers: Offer[] | null;
}

export interface RoundOutcome {
  holder: { id: string; name: string } | null;
  decoy: { id: string; name: string } | null;
  mission: { title: string; description: string; difficulty: Difficulty; xp: number } | null;
  completed: boolean;
  caught: boolean;
  lines: { kind: "good" | "bad" | "info" | "decoy"; text: string }[];
}

export interface LastRound {
  id: string;
  number: number;
  resolved_at: string;
  outcome: RoundOutcome;
}

export interface IncomingAccusation {
  id: string;
  by: string;
  guess: string | null;
  round_id: string | null;
  created_at: string;
}

export interface MyAccusation {
  id: string;
  accused_id: string;
  accused: string;
  status: AccusationStatus;
  guess: string | null;
  created_at: string;
  resolved_at: string | null;
  revealed_mission: { title: string; description: string } | null;
}

export interface LogEvent {
  id: number;
  type: string;
  payload: Record<string, unknown>;
  created_at: string;
  visibility: "public" | "private";
}

export interface GameState {
  server_now: string;
  game: GameInfo;
  me: Me;
  participants: Participant[];
  my_mission: MyMission | null;
  round: RoundInfo | null;
  last_round: LastRound | null;
  incoming_accusations: IncomingAccusation[];
  my_accusations: MyAccusation[];
  logbook: LogEvent[];
  xp_history: { amount: number; reason: string; created_at: string }[];
  achievements: { code: string; title: string; description: string }[];
}

export interface WrappedMission {
  title: string;
  description: string;
  difficulty: Difficulty;
  category: Category;
  status: "active" | "completed" | "discovered" | "expired";
  source: string;
  round: number | null;
  seconds: number | null;
  duo_partner: string | null;
  twist: "bait" | "suspect" | null;
}

export interface WrappedPlayer {
  id: string;
  name: string;
  xp: number;
  is_host: boolean;
  status: string;
  missions: WrappedMission[];
  completed: number;
  discovered: number;
  accusations_made: number;
  accusations_correct: number;
  times_accused: number;
  decoy_hits: number;
  achievements: { code: string; title: string; description: string }[];
}

export interface Wrapped {
  game: { id: string; title: string; code: string; mode: GameMode; started_at: string; ended_at: string; drinks_enabled: boolean };
  players: WrappedPlayer[];
  duos: { title: string; bonus_awarded: boolean; a: { name: string; mission: string }; b: { name: string; mission: string } }[];
  accusations: { accuser: string; accused: string; status: "correct" | "incorrect"; guess: string | null; fooled: boolean; hit_decoy: boolean; created_at: string; round: number | null }[];
  rounds: { number: number; outcome: RoundOutcome }[];
  totals: {
    missions_completed: number;
    missions_discovered: number;
    accusations: number;
    xp: number;
    fastest_completion: { name: string; title: string; seconds: number } | null;
    duration_seconds: number;
  };
}
