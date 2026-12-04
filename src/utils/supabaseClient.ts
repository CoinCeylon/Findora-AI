import { createClient, SupabaseClient } from '@supabase/supabase-js';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const rawSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

const isPlaceholderValue = (val: string): boolean => {
  const lower = val.toLowerCase();
  return !lower || lower.includes('your_supabase_project_ref') || lower.includes('your-project') || lower.endsWith('...');
};

const supabaseUrl = !isPlaceholderValue(rawSupabaseUrl) && rawSupabaseUrl.startsWith('https://')
  ? rawSupabaseUrl
  : '';
const supabaseAnonKey = !isPlaceholderValue(rawSupabaseAnonKey)
  ? rawSupabaseAnonKey
  : '';

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true
      }
    });
  }
  return client;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey && supabaseUrl.startsWith('https://'));
}

export const supabase = getSupabaseClient();
