-- Add permanent streaming_device_code column to profiles table for Findora Streaming Studio
-- Safe, idempotent migration (IF NOT EXISTS)

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS streaming_device_code TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_streaming_device_code_uidx
  ON public.profiles (streaming_device_code)
  WHERE streaming_device_code IS NOT NULL;
