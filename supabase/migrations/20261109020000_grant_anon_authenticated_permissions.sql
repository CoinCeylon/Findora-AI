-- Migration: 20261109020000_grant_anon_authenticated_permissions.sql
-- Description: Ensure anon, authenticated, and service_role have appropriate schema usage and select permissions for public marketplace tables

DO $$
BEGIN
  -- Grant usage on public schema to standard Supabase roles
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

  -- Grant select to anon and authenticated on all existing tables
  GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;

  -- Grant full privileges to service_role on all existing tables and sequences
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
  GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
  GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;

  -- Ensure future tables automatically grant SELECT to anon and authenticated
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO service_role;
EXCEPTION
  WHEN OTHERS THEN
    -- Ignore if role does not exist in local development environments
    NULL;
END $$;
