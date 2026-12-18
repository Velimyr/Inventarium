// Колонки для сторінок, які відкриваються без входу.
//
// Пошту автора (email) відвідувачам не віддаємо, тож публічні сторінки не
// роблять select('*'), а перелічують колонки. Нова колонка в таблиці з'явиться
// на сайті лише після того, як її додати до lib/mcp/publicColumns.ts.

import { PUBLIC_RECORD_COLUMNS, PUBLIC_UNIDENTIFIED_COLUMNS } from './mcp/publicColumns';

/** records: показ, пошук, порівняння. */
export const RECORD_COLUMNS = PUBLIC_RECORD_COLUMNS;

/**
 * records: повна копія рядка для пропозиції редагування. created_at і
 * created_by потрібні, бо records_edit зберігає весь запис, а не лише зміни.
 */
export const RECORD_EDIT_COLUMNS = `${RECORD_COLUMNS}, created_at, created_by`;

/** records_notidentify. */
export const UNIDENTIFIED_COLUMNS = PUBLIC_UNIDENTIFIED_COLUMNS;

/** records_notidentify_points. created_by — щоб автор міг змінити свою точку. */
export const UNIDENTIFIED_POINT_COLUMNS = [
  'id',
  'notidentify_record_id',
  'old_province',
  'old_district',
  'old_community',
  'old_settlement_type',
  'old_settlement_name',
  'current_region',
  'current_district',
  'current_community',
  'current_settlement_type',
  'current_settlement_name',
  'latitude',
  'longitude',
  'mark_type',
  'inventory_start_page',
  'inventory_type',
  'notes',
  'created_by',
].join(', ');
