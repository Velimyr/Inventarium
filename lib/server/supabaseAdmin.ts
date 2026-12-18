// Клієнт Supabase із секретним ключем. ЛИШЕ для серверного коду (pages/api).
//
// Секретний ключ обходить RLS, тож усе, що робиться через цей клієнт, має саме
// перевіряти, хто й що просить. У браузер він потрапити не може: змінна
// SUPABASE_SECRET_KEY не має префікса NEXT_PUBLIC_.

import type { NextApiRequest } from 'next';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (client) return client;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error('Не задано NEXT_PUBLIC_SUPABASE_URL або SUPABASE_SECRET_KEY');
  }

  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

/** Користувач за access-токеном із заголовка Authorization або null. */
export async function getRequestUser(req: NextApiRequest): Promise<User | null> {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';
  if (!token) return null;

  const { data, error } = await getSupabaseAdmin().auth.getUser(token);
  return error ? null : data.user;
}

/** Чи є користувач у admin_users (будь-яка роль: admin або superuser). */
export async function isStaffUser(userId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('admin_users')
    .select('id')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);
