// Public Supabase settings. The anon (publishable) key is meant to be public: it only
// allows what row-level security allows. Values set in Vercel take precedence.
// The service role key is NEVER stored here: it lives only in Vercel's environment variables.
const DEFAULT_URL = "https://ukogpmmtyegntyioeegk.supabase.co";
const DEFAULT_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVrb2dwbW10eWVnbnR5aW9lZWdrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczOTk0NzgsImV4cCI6MjExMjk3NTQ3OH0.jC7em6GwIqC_tG-cv7O1pHpLeB_5rDOD7QPlG80-k9M";

export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || DEFAULT_URL).replace(/\/+$/, "");
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || DEFAULT_ANON_KEY;
