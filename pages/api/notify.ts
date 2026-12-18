import type { NextApiRequest, NextApiResponse } from 'next';
import { MESSAGE_TYPES, type MessageType } from '../../lib/messageUtils';
import { ADMIN_EVENTS, buildAdminEventText, type AdminEvent } from '../../lib/server/adminEvents';
import { deliver, getAdminIds } from '../../lib/server/notify';
import { getRequestUser, isStaffUser, isUuid } from '../../lib/server/supabaseAdmin';

// Сповіщення з сайту. Два види запитів:
//   { event, id, siblings? }                  — адмінам про подію; доступно всім,
//                                               бо додавати інвентарі можна без входу;
//   { toUserId, messageType, messageText }    — користувачу від модератора.

const MAX_TEXT = 4000;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Method not allowed' });

  try {
    const body = req.body || {};
    const user = await getRequestUser(req);

    if (body.event !== undefined) {
      if (!ADMIN_EVENTS.includes(body.event) || !isUuid(body.id)) {
        return res.status(400).json({ success: false, error: 'Некоректний запит' });
      }
      const siblings = Number.isInteger(body.siblings) ? Math.max(0, Math.min(body.siblings, 1000)) : 0;
      const message = await buildAdminEventText(body.event as AdminEvent, body.id, siblings);
      if (message) {
        await deliver({ fromUserId: user?.id ?? null, toUserIds: await getAdminIds(), ...message });
      }
      return res.status(200).json({ success: true });
    }

    if (!user) return res.status(401).json({ success: false, error: 'Ви не авторизовані' });
    if (!(await isStaffUser(user.id))) {
      return res.status(403).json({ success: false, error: 'Недостатньо прав' });
    }

    const { toUserId, messageType, messageText } = body;
    const knownType = Object.values(MESSAGE_TYPES).includes(messageType);
    if (!isUuid(toUserId) || !knownType || typeof messageText !== 'string' || !messageText.trim()) {
      return res.status(400).json({ success: false, error: 'Некоректний запит' });
    }

    await deliver({
      fromUserId: user.id,
      toUserIds: [toUserId],
      messageType: messageType as MessageType,
      messageText: messageText.slice(0, MAX_TEXT),
    });
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('[notify] помилка:', err);
    return res.status(500).json({ success: false, error: 'Не вдалося надіслати сповіщення' });
  }
}
