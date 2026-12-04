-- One-time recovery: restore public access if the site was left in maintenance.
-- Supports both the current dedicated settings table and the former content_sections row.
BEGIN;

DO $$
DECLARE
  content_type text;
  update_sql text;
BEGIN
  IF to_regclass('public.platform_maintenance') IS NOT NULL THEN
    UPDATE public.platform_maintenance
       SET is_enabled = false,
           estimated_return_time = NULL,
           updated_at = now()
     WHERE id = 'global';
  END IF;

  IF to_regclass('public.content_sections') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'content_sections'
          AND column_name = 'slug'
     )
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'content_sections'
          AND column_name = 'content'
     ) THEN
    SELECT data_type INTO content_type
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'content_sections'
       AND column_name = 'content';

    IF content_type = 'jsonb' THEN
      update_sql := $sql$
        UPDATE public.content_sections
           SET content = jsonb_set(
                 jsonb_set(COALESCE(content, '{}'::jsonb), '{is_enabled}', 'false'::jsonb, true),
                 '{estimated_return_time}', 'null'::jsonb, true)
         WHERE slug = 'maintenance'
      $sql$;
    ELSIF content_type = 'json' THEN
      update_sql := $sql$
        UPDATE public.content_sections
           SET content = jsonb_set(
                 jsonb_set(COALESCE(content::jsonb, '{}'::jsonb), '{is_enabled}', 'false'::jsonb, true),
                 '{estimated_return_time}', 'null'::jsonb, true)::json
         WHERE slug = 'maintenance'
      $sql$;
    ELSIF content_type IN ('text', 'character varying') THEN
      update_sql := $sql$
        UPDATE public.content_sections
           SET content = jsonb_set(
                 jsonb_set(COALESCE(NULLIF(content, '')::jsonb, '{}'::jsonb), '{is_enabled}', 'false'::jsonb, true),
                 '{estimated_return_time}', 'null'::jsonb, true)::text
         WHERE slug = 'maintenance'
      $sql$;
    END IF;

    IF update_sql IS NOT NULL THEN
      EXECUTE update_sql;
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'content_sections'
           AND column_name = 'updated_at'
      ) THEN
        UPDATE public.content_sections
           SET updated_at = now()
         WHERE slug = 'maintenance';
      END IF;
    END IF;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
