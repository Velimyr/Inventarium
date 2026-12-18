import type { NextApiRequest, NextApiResponse } from 'next';
import { getAppSetting, REPORT_ADD_PROBLEMS } from '../../lib/appSettings';
import { getAdminIds, getChatIds, saveMessages, sendTelegramDocument } from '../../lib/server/notify';
import { getRequestUser, getSupabaseAdmin } from '../../lib/server/supabaseAdmin';

// Звіт адмінам про невдачу додавання інвентаря, двома каналами:
//   1. Telegram — повні дані форми окремим JSON-файлом;
//   2. /messages — короткий підсумок (файл сюди не вкласти), щоб звіт бачили
//      й ті, хто не підключив бот.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Сервер — джерело правди щодо того, чи звітувати взагалі.
    const enabled = await getAppSetting(getSupabaseAdmin(), REPORT_ADD_PROBLEMS, false);
    if (enabled !== true) return res.status(200).json({ skipped: true });

    const { source, reason, email, formData } = req.body || {};
    const user = await getRequestUser(req);

    const adminIds = await getAdminIds();
    if (adminIds.length === 0) return res.status(200).json({ sent: 0 });

    const payload = {
      source: source || 'unknown',
      reason: reason || '',
      email: email || null,
      userId: user?.id ?? null,
      submittedAt: new Date().toISOString(),
      formData: formData ?? null,
    };

    const settlement =
      [formData?.current_settlement_type, formData?.current_settlement_name].filter(Boolean).join(' ') || '—';
    try {
      await saveMessages({
        fromUserId: user?.id ?? null,
        toUserIds: adminIds,
        messageType: 'other',
        messageText:
          `⚠️ Користувачу не вдалося додати інвентар.\n\n` +
          `Причина: ${payload.reason || '—'}\n` +
          `Населений пункт: ${settlement}\n` +
          `Рік: ${formData?.inventory_year || '—'}\n` +
          `Шифр справи: ${formData?.case_signature || '—'}\n` +
          `Email: ${payload.email || '—'}\n\n` +
          `Повні дані — у JSON-файлі в Telegram-боті (якщо бот підключено).`,
      });
    } catch (err) {
      console.error('Не вдалося створити повідомлення в /messages:', err);
    }

    const sent = await sendTelegramDocument(await getChatIds(adminIds), {
      filename: `inventory-error-${Date.now()}.json`,
      content: JSON.stringify(payload, null, 2),
      caption:
        `⚠️ Не вдалося додати інвентар\n` +
        `Джерело: ${payload.source}\n` +
        `Причина: ${payload.reason || '—'}\n` +
        `Email: ${payload.email || '—'}`,
    });

    return res.status(200).json({ sent });
  } catch (e) {
    console.error('report-add-problem error:', e);
    return res.status(500).json({ error: 'Internal error' });
  }
}
