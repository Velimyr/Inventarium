// Доставка сповіщень: повідомлення в /messages і, якщо підключено, у Telegram.
//
// Живе на сервері, бо потребує списку адмінів і чужих telegram_chat_id —
// браузерові користувача ці дані не віддаємо.

import { ADMIN_ROLE } from '../adminUsers';
import { getMessageTypeLabel, type MessageType } from '../messageUtils';
import { getSupabaseAdmin } from './supabaseAdmin';

const telegramUrl = (method: string) =>
  `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`;

async function sendTelegram(chatId: string | number, text: string) {
  const response = await fetch(telegramUrl('sendMessage'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'Markdown' }),
  });
  if (!response.ok) console.error('Помилка відправки в Telegram:', await response.text());
}

/** Файл у Telegram кожному з чатів; повертає кількість доставлених. */
export async function sendTelegramDocument(
  chatIds: (string | number)[],
  { filename, content, caption }: { filename: string; content: string; caption: string }
): Promise<number> {
  let sent = 0;
  for (const chatId of chatIds) {
    const form = new FormData();
    form.append('chat_id', String(chatId));
    form.append('caption', caption.slice(0, 1024));
    form.append('document', new Blob([content], { type: 'application/json' }), filename);

    const response = await fetch(telegramUrl('sendDocument'), { method: 'POST', body: form });
    if (response.ok) sent++;
    else console.error('sendDocument error:', await response.text());
  }
  return sent;
}

export async function getAdminIds(): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('admin_users')
    .select('id')
    .eq('role', ADMIN_ROLE);
  if (error) throw error;
  return (data || []).map((row) => row.id as string);
}

export async function getChatIds(userIds: string[]): Promise<(string | number)[]> {
  if (userIds.length === 0) return [];
  const { data, error } = await getSupabaseAdmin()
    .from('profiles')
    .select('telegram_chat_id')
    .in('user_id', userIds);
  if (error) {
    console.error('Не вдалося прочитати telegram_chat_id:', error);
    return [];
  }
  return (data || []).map((row) => row.telegram_chat_id).filter(Boolean);
}

/**
 * Записує повідомлення в /messages кожному отримувачу.
 *
 * messages.from_user_id обов'язковий і посилається на auth.users, а подія може
 * прийти від людини без входу. Тоді відправником вказуємо самого отримувача:
 * сторінка /messages відправника не показує.
 */
export async function saveMessages(params: {
  fromUserId: string | null;
  toUserIds: string[];
  messageType: MessageType;
  messageText: string;
}) {
  const { fromUserId, toUserIds, messageType, messageText } = params;
  if (toUserIds.length === 0) return;

  const { error } = await getSupabaseAdmin()
    .from('messages')
    .insert(
      toUserIds.map((toUserId) => ({
        from_user_id: fromUserId ?? toUserId,
        to_user_id: toUserId,
        message_type: messageType,
        message_text: messageText,
        event_date: new Date().toISOString(),
        is_read: false,
      }))
    );
  if (error) throw error;
}

/** Повідомлення в /messages і в Telegram. Збій Telegram доставку не скасовує. */
export async function deliver(params: Parameters<typeof saveMessages>[0]) {
  await saveMessages(params);

  const text = `🔔 ${getMessageTypeLabel(params.messageType)}\n\n${params.messageText}`;
  for (const chatId of await getChatIds(params.toUserIds)) {
    try {
      await sendTelegram(chatId, text);
    } catch (err) {
      console.error('Помилка відправки в Telegram:', err);
    }
  }
}
