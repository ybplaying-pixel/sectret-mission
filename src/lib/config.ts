// Public Supabase connection details for the live game.
// These are meant to ship in the browser: security comes from Row Level Security
// and the server-side game functions, not from keeping these secret.
// NEVER put a service_role / sb_secret_ key here.
// Environment variables (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY)
// take precedence when they hold valid values.
export const DEFAULT_SUPABASE_URL = "https://akljgbangzbczliekddh.supabase.co";
export const DEFAULT_SUPABASE_KEY = "sb_publishable_87WlaEA3FYCnKQuXe0cZYQ_HTucLC4x";
