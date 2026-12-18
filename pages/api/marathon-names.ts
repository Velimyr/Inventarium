import type { NextApiRequest, NextApiResponse } from 'next';
import { getRequestUser, getSupabaseAdmin, isUuid } from '../../lib/server/supabaseAdmin';

// Імена учасників марафону для таблиці лідерів. Із профілю віддаємо лише ім'я.

const MAX_USERS = 300;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const user = await getRequestUser(req);
    if (!user) return res.status(401).json({ error: 'Ви не авторизовані' });

    const userIds = req.body?.userIds;
    if (!Array.isArray(userIds) || userIds.length > MAX_USERS || !userIds.every(isUuid)) {
      return res.status(400).json({ error: 'Некоректний запит' });
    }

    const { data, error } = await getSupabaseAdmin()
      .from('profiles')
      .select('user_id, name')
      .in('user_id', userIds);
    if (error) throw error;

    const names: Record<string, string> = {};
    for (const { user_id, name } of data || []) {
      // Хто не вказав імені, у того в name записано пошту (див. UserContext)
      if (name && !name.includes('@')) names[user_id] = name;
    }
    return res.status(200).json({ names });
  } catch (err) {
    console.error('[marathon-names] помилка:', err);
    return res.status(500).json({ error: 'Не вдалося отримати імена' });
  }
}
