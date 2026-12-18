// Події, про які сповіщаємо адмінів. Браузер передає лише назву події та id
// рядка, а текст сервер складає сам із бази: інакше через ендпоінт можна було б
// надіслати адмінам будь-що, навіть без входу.

import type { MessageType } from '../messageUtils';
import { getSupabaseAdmin } from './supabaseAdmin';

export const ADMIN_EVENTS = ['new', 'new_edit', 'key_new', 'key_edit_new'] as const;
export type AdminEvent = (typeof ADMIN_EVENTS)[number];

// Сповіщення про новий рядок надсилається одразу після його створення. Старіші
// рядки відкидаємо, щоб тим самим id не можна було сповіщати знову й знову.
const FRESH_MS = 5 * 60 * 1000;

// records_unverified.created_at — timestamp без зони (час бази, UTC),
// map_keys*.created_at — із зоною.
const isFresh = (createdAt: string | null) => {
  if (!createdAt) return false;
  const hasZone = /(Z|[+-]\d{2}(:?\d{2})?)$/.test(createdAt);
  const time = Date.parse(hasZone ? createdAt : `${createdAt}Z`);
  return Number.isFinite(time) && Date.now() - time < FRESH_MS;
};

async function findRow(table: string, columns: string, id: string): Promise<any | null> {
  const { data, error } = await getSupabaseAdmin().from(table).select(columns).eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

/** Текст сповіщення або null, якщо сповіщати нема про що. */
export async function buildAdminEventText(
  event: AdminEvent,
  id: string,
  siblings: number
): Promise<{ messageType: MessageType; messageText: string } | null> {
  if (event === 'new') {
    const row = await findRow(
      'records_unverified',
      'created_at, email, current_region, current_district, current_community, current_settlement_type, current_settlement_name',
      id
    );
    if (!row || !isFresh(row.created_at)) return null;
    return {
      messageType: 'new',
      messageText:
        `Новий інвентар очікує на перевірку.\n\n` +
        `**Дані інвентаря:**\n\n` +
        `Область: ${row.current_region}\n` +
        `Район: ${row.current_district}\n` +
        `Громада: ${row.current_community}\n` +
        `Населений пункт: ${row.current_settlement_type} ${row.current_settlement_name}\n\n` +
        `Email автора: ${row.email}`,
    };
  }

  if (event === 'new_edit') {
    const row = await findRow('records_edit', 'email', id);
    if (!row) return null;
    const extra = siblings > 0 ? ` та ще ${siblings} записів тієї самої справи` : '';
    const messageText =
      `Інвентар відредаговано ${id}${extra}, очікує на перевірку.\n\n` +
      `Email автора редагування: ${row.email}`;

    // created_at у records_edit скопійовано з самого запису, тож свіжість за ним
    // не визначити. Натомість не повторюємо те саме сповіщення частіше, ніж раз
    // на хвилину.
    const { count, error } = await getSupabaseAdmin()
      .from('messages')
      .select('message_id', { count: 'exact', head: true })
      .eq('message_type', 'new_edit')
      .like('message_text', `Інвентар відредаговано ${id}%`)
      .gte('event_date', new Date(Date.now() - 60 * 1000).toISOString());
    if (error) throw error;
    return count ? null : { messageType: 'new_edit', messageText };
  }

  if (event === 'key_new') {
    const row = await findRow('map_keys', 'created_at, name, center, points, email', id);
    if (!row || !isFresh(row.created_at)) return null;
    return {
      messageType: 'key_new',
      messageText:
        `Новий ключ "${row.name}" очікує на перевірку.\n\n` +
        `Центр: ${row.center?.type} ${row.center?.name}\n` +
        `Населених пунктів: ${row.points?.length ?? 0}\n` +
        `Email автора: ${row.email}`,
    };
  }

  const row = await findRow('map_keys_edit', 'created_at, key_id, name, points, email', id);
  if (!row || !isFresh(row.created_at)) return null;
  const original = await findRow('map_keys', 'name', row.key_id);
  return {
    messageType: 'key_edit_new',
    messageText:
      `Запропоновано зміни до ключа "${original?.name ?? row.name}".\n\n` +
      `Нова назва: ${row.name}\n` +
      `Населених пунктів: ${(row.points?.length ?? 0) + 1}\n` +
      `Email автора пропозиції: ${row.email}`,
  };
}
