/**
 * Findora AI: Customer & User-Facing Error Sanitizer
 * Ensures internal PostgreSQL codes, table/column names, migration paths,
 * SQL instructions, and project references are never displayed to shoppers or
 * regular users.
 */

const TECHNICAL_ERROR_PATTERN =
  /42501|PGRST\d*|42P01|42703|23505|23503|23514|supabase\/migrations|sql editor|\.sql\b|missing(?:\s+supabase)?\s+table|permission denied for (?:table|schema|sequence|relation)|row-level security|relation\s+"[^"]+"|column\s+"[^"]+"|could not find the (?:table|column)|schema cache|zqfldbfybxmovfzcvjzk|osrtxxchcwyscmhzxxve|on project [a-z0-9]{12,}|\b(?:service_providers|service_listings|service_bookings|job_postings|job_applications|education_classes|education_enrollments|audit_logs|hospitality_menu_items|driver_profiles)\b|(?:carpenter|architect|beauty|salon|other_service)_[a-z_]+/i;

export const FRIENDLY_LISTINGS_ERROR =
  "We couldn't load listings right now. Please try again.";

export const FRIENDLY_SERVICE_UNAVAILABLE_ERROR =
  'This service is temporarily unavailable. Please try again in a moment.';

export function containsTechnicalDiagnostics(message: unknown): boolean {
  const str = typeof message === 'string' ? message : String((message as any)?.message || message || '');
  if (!str) return false;
  return TECHNICAL_ERROR_PATTERN.test(str);
}

export function sanitizeUserErrorMessage(
  input: unknown,
  fallback: string = FRIENDLY_LISTINGS_ERROR
): string {
  const raw =
    typeof input === 'string'
      ? input.trim()
      : typeof (input as any)?.error === 'string'
        ? (input as any).error.trim()
        : typeof (input as any)?.message === 'string'
          ? (input as any).message.trim()
          : '';

  if (!raw) return fallback;
  if (TECHNICAL_ERROR_PATTERN.test(raw)) {
    return fallback;
  }
  return raw;
}

export type PortalSectionErrors = Record<string, string>;

export function sanitizeSectionErrors(
  raw: unknown,
  fallback: string = FRIENDLY_LISTINGS_ERROR
): PortalSectionErrors | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const cleaned: PortalSectionErrors = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim()) {
      cleaned[key] = sanitizeUserErrorMessage(value, fallback);
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

