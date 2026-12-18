import type { NextApiRequest, NextApiResponse } from 'next';
import { getRequestUser, getSupabaseAdmin, isUuid } from '../../lib/server/supabaseAdmin';

// Зберігає посилання на щойно створений проєкт CoBook. Лише якщо в запису його
// ще немає: замінити чи стерти наявне через цей ендпоінт не можна.

const PROJECT_PATH = /^projects\/\d+$/;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const user = await getRequestUser(req);
    if (!user) return res.status(401).json({ error: 'Ви не авторизовані' });

    const { id, projectUrl } = req.body || {};
    let path = '';
    try {
      path = new URL(projectUrl).pathname.replace(/^\/+|\/+$/g, '');
    } catch {
      // лишається порожнім — відхилимо нижче
    }
    if (!isUuid(id) || !PROJECT_PATH.test(path)) {
      return res.status(400).json({ error: 'Некоректний запит' });
    }

    const { data, error } = await getSupabaseAdmin()
      .from('records')
      .update({ cobook_link: path })
      .eq('id', id)
      .is('cobook_link', null)
      .select('id');
    if (error) throw error;

    return res.status(200).json({ saved: data.length > 0 });
  } catch (err) {
    console.error('[cobook-link] помилка:', err);
    return res.status(500).json({ error: 'Не вдалося зберегти посилання' });
  }
}
