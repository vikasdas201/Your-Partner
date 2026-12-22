-- Additive credentials table for Spring Boot JWT authentication.
-- Reuses existing public.profiles rows without modifying Supabase auth.users.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.auth_credentials (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS so PostgREST/anon clients cannot read password hashes if running on Supabase Postgres.
ALTER TABLE public.auth_credentials ENABLE ROW LEVEL SECURITY;

-- Example: attach email + BCrypt password to an existing public.profiles row
-- (pgcrypto's crypt(..., gen_salt('bf', 10)) produces a Spring BCrypt-compatible hash):
--
-- INSERT INTO public.auth_credentials (user_id, email, password_hash)
-- VALUES (
--   '<EXISTING_PROFILE_UUID>',
--   'admin@yourpartner.com',
--   crypt('YourStrongPassword', gen_salt('bf', 10))
-- )
-- ON CONFLICT (user_id) DO UPDATE SET
--   email = EXCLUDED.email,
--   password_hash = EXCLUDED.password_hash;
