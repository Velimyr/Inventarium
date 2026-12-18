import type { NextApiRequest, NextApiResponse } from 'next';
import { unidentifiedUrl } from '../../../lib/mcp/links';
import { deliver, getAdminIds } from '../../../lib/server/notify';
import { getRequestUser, getSupabaseAdmin, isUuid } from '../../../lib/server/supabaseAdmin';

// Завершення ідентифікації: статус new → review і сповіщення адмінам.
// Доступно кожному, хто увійшов: інвентар часто ідентифікує не той, хто додав.

const REQUIRED_POINT_FIELDS = [
  'current_region',
  'current_district',
  'current_community',
  'current_settlement_type',
  'current_settlement_name',
  'old_settlement_type',
  'old_settlement_name',
  'latitude',
  'longitude',
  'mark_type',
  'email',
];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const user = await getRequestUser(req);
    if (!user) return res.status(401).json({ error: 'Увійдіть, щоб завершити ідентифікацію' });

    const id = req.body?.id;
    if (!isUuid(id)) return res.status(400).json({ error: 'Некоректний запит' });

    const supabase = getSupabaseAdmin();

    const { data: points, error: pointsError } = await supabase
      .from('records_notidentify_points')
      .select(REQUIRED_POINT_FIELDS.join(', '))
      .eq('notidentify_record_id', id);
    if (pointsError) throw pointsError;

    if (!points || points.length === 0) {
      return res
        .status(400)
        .json({ error: 'Додайте хоча б один населений пункт перед завершенням ідентифікації' });
    }
    const isEmpty = (value: unknown) => value === null || value === undefined || value === '';
    if (points.some((point: any) => REQUIRED_POINT_FIELDS.some((field) => isEmpty(point[field])))) {
      return res.status(400).json({ error: "У населених пунктах заповнено не всі обов'язкові поля" });
    }

    const { data: updated, error } = await supabase
      .from('records_notidentify')
      .update({ status: 'review' })
      .eq('id', id)
      .eq('status', 'new')
      .select('id');
    if (error) throw error;
    if (updated.length === 0) {
      return res.status(409).json({ error: 'Неможливо завершити ідентифікацію цього інвентаря' });
    }

    // Статус уже змінено, тож збій сповіщення помилкою для користувача не є
    try {
      await deliver({
        fromUserId: user.id,
        toUserIds: await getAdminIds(),
        messageType: 'new_identified',
        messageText:
          `Новий інвентар ідентифіковано, він очікує на перевірку.\n\n` +
          `[Переглянути щойно ідентифікований інвентар](${unidentifiedUrl(id)})`,
      });
    } catch (err) {
      console.error('[unidentified/complete] не вдалося сповістити адмінів:', err);
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('[unidentified/complete] помилка:', err);
    return res.status(500).json({ error: 'Не вдалося завершити ідентифікацію' });
  }
}
