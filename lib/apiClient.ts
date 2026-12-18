import { supabase } from './supabaseClient';

/**
 * POST на власний API сайту. Якщо користувач увійшов, додає його access-токен —
 * за ним сервер дізнається, хто звертається.
 */
export async function postApi<T = any>(
  url: string,
  body: unknown
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

  const payload = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data: payload };
}
