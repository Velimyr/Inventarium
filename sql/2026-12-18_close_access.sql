-- Закриття зайвих доступів до бази.
--
-- НЕ ЗАСТОСОВАНО. Порядок:
--   1) опублікувати код сайту, який уже не покладається на відкритий доступ;
--   2) перевести нічні задачі Inventarium_backup (update_cobook_transcript.py,
--      backup_supabase.py) на секретний ключ: після блоку 5 публічним ключем
--      транскрипти не збережуться, а після блоків 1, 4 і 6 JSON-копія не зробиться;
--   3) виконати блоки по черзі, перевіряючи сайт. Кожен блок — окрема транзакція.
-- Повернути все назад: 2026-12-18_close_access_rollback.sql
--
-- До цих змін файл у публічний репозиторій не комітити.

-- ---------------------------------------------------------------------------
-- 0. Хто є хто. SECURITY DEFINER, щоб політика admin_users могла перевіряти
--    роль, не звертаючись сама до себе.
-- ---------------------------------------------------------------------------
begin;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admin_users a
    where a.id = (select auth.uid()) and a.role = 'admin'
  );
$$;

-- admin або superuser
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users a where a.id = (select auth.uid()));
$$;

revoke execute on function public.is_admin(), public.is_staff() from public, anon;
grant execute on function public.is_admin(), public.is_staff() to authenticated, service_role;

commit;

-- ---------------------------------------------------------------------------
-- 1. Профілі: читає власник і адмін; змінити можна лише ім'я і токен Telegram.
-- ---------------------------------------------------------------------------
begin;

drop policy "Enable read access for all users" on public.profiles;
drop policy "Enable insert access for all users" on public.profiles;

create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (user_id = (select auth.uid()));

revoke all on public.profiles from anon;
revoke update on public.profiles from authenticated;
grant update (name, telegram_link_token) on public.profiles to authenticated;

commit;

-- ---------------------------------------------------------------------------
-- 2. Адміни: список бачать лише самі адміни й superuser (він потрібен на
--    сторінці масового підтвердження).
-- ---------------------------------------------------------------------------
begin;

-- Ця політика діяла й для відвідувачів без входу та заглядала в admin_users.
-- Без цієї заміни вони не змогли б прочитати app_settings.
drop policy app_settings_write on public.app_settings;
create policy app_settings_write on public.app_settings
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy "Allow admin delete" on public.records_unverified;
create policy records_unverified_delete_staff on public.records_unverified
  for delete to authenticated using ((select public.is_staff()));

drop policy "Enable read access for all users" on public.admin_users;
create policy admin_users_select_staff on public.admin_users
  for select to authenticated using ((select public.is_staff()));

revoke all on public.admin_users from anon;

commit;

-- ---------------------------------------------------------------------------
-- 3. Функції, які має викликати лише сервер.
-- ---------------------------------------------------------------------------
begin;

revoke execute on function public.link_telegram(uuid, bigint) from public, anon, authenticated;
revoke execute on function public.link_telegram(text, bigint) from public, anon, authenticated;
revoke execute on function public.update_embedding(uuid, public.vector, text) from public, anon, authenticated;
revoke execute on function public.karma_user_totals() from public, anon, authenticated;

commit;

-- ---------------------------------------------------------------------------
-- 4. Пошти авторів: без входу не читаються. Перелік колонок — усі, крім email.
--    Нову колонку треба буде дописати сюди окремим grant select.
-- ---------------------------------------------------------------------------
begin;

revoke select on public.records from anon;
grant select (
  id, approved, created_at, created_by,
  old_province, old_district, old_community, old_settlement_type, old_settlement_name,
  current_country, current_region, current_district, current_community,
  current_settlement_type, current_settlement_name, latitude, longitude, mark_type,
  case_signature, additional_case_signature, is_ukrainian_archive,
  archive, fonds, series, record, case_title, case_date,
  inventory_year, inventory_type, inventory_start_page, pages_count, scans_url, notes,
  cobook_link, cobook_transcript
) on public.records to anon;

-- Пропозиції правок: без входу сайт лише перевіряє, чи пропозиція вже є.
-- Пошта тут ще й усередині json_full_data.
revoke select on public.records_edit from anon;
grant select (id) on public.records_edit to anon;

revoke select on public.records_unverified from anon;
grant select (
  id, approved, created_at, created_by,
  old_province, old_district, old_community, old_settlement_type, old_settlement_name,
  current_country, current_region, current_district, current_community,
  current_settlement_type, current_settlement_name, latitude, longitude, mark_type,
  case_signature, additional_case_signature, is_ukrainian_archive,
  archive, fonds, series, record, case_title, case_date,
  inventory_year, inventory_type, inventory_start_page, pages_count, scans_url, notes
) on public.records_unverified to anon;

revoke select on public.records_notidentify from anon;
grant select (
  id, status, created_at, created_by,
  case_signature, additional_case_signature, archive, fonds, series, record,
  case_title, case_date, inventory_year, inventory_type, pages_count, scans_url, notes
) on public.records_notidentify to anon;

revoke select on public.records_notidentify_points from anon;
grant select (
  id, notidentify_record_id, approved, created_at, created_by,
  old_province, old_district, old_community, old_settlement_type, old_settlement_name,
  current_region, current_district, current_community,
  current_settlement_type, current_settlement_name, latitude, longitude, mark_type,
  case_signature, additional_case_signature, is_ukrainian_archive,
  archive, fonds, series, record, case_title, case_date,
  inventory_year, inventory_type, inventory_start_page, pages_count, scans_url, notes
) on public.records_notidentify_points to anon;

revoke select on public.map_keys from anon;
grant select (
  id, name, source, description, center, points, status, polygon_variant, polygon, created_at
) on public.map_keys to anon;

commit;

-- ---------------------------------------------------------------------------
-- 5. Додавання, зміна й видалення.
-- ---------------------------------------------------------------------------
begin;

-- Реєстр: змінює адмін, додає адмін або superuser (масове підтвердження).
-- Посилання на CoBook і транскрипт записує сервер секретним ключем.
drop policy "Allow update cobook_transcript" on public.records;
drop policy "Users can update their own rows" on public.records;
create policy records_update_admin on public.records
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Раніше будь-хто після входу міг додати запис у реєстр повз перевірку.
drop policy "Allow insert for authenticated users" on public.records;
drop policy "Users can insert rows with their created_by" on public.records;
create policy records_insert_staff on public.records
  for insert to authenticated with check ((select public.is_staff()));

-- Пропозиції правок: видаляє адмін (після підтвердження чи відхилення).
drop policy "Enable delete for users based on user_id" on public.records_edit;
create policy records_edit_delete_admin on public.records_edit
  for delete to authenticated using ((select public.is_admin()));

-- Чернетки: змінює автор або адмін.
drop policy "Update rows" on public.records_unverified;
create policy records_unverified_update_own_or_admin on public.records_unverified
  for update to authenticated
  using (created_by = (select auth.uid()) or (select public.is_admin()))
  with check (created_by = (select auth.uid()) or (select public.is_admin()));

-- Неідентифіковані: інвентар змінює адмін (завершення ідентифікації йде через
-- сервер), населений пункт — автор або адмін.
drop policy "Enable update access for all users" on public.records_notidentify;
create policy records_notidentify_update_admin on public.records_notidentify
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy "Enable update access for all users" on public.records_notidentify_points;
create policy records_notidentify_points_update_own_or_admin on public.records_notidentify_points
  for update to authenticated
  using (created_by = (select auth.uid()) or (select public.is_admin()))
  with check (created_by = (select auth.uid()) or (select public.is_admin()));

-- Вектори пише лише сервер.
drop policy "Enable insert for authenticated users only" on public.records_vector;
drop policy "Enable update access for all users" on public.records_vector;

-- Повідомлення: сповіщення надсилає сервер, розсилку — адмін.
drop policy "insert messages for authenticated users" on public.messages;
create policy messages_insert_admin on public.messages
  for insert to authenticated with check ((select public.is_admin()));

commit;

-- ---------------------------------------------------------------------------
-- 6. Підписки: читає власник; адмін і superuser — щоб повідомити підписників
--    про новий інвентар. Змінює адмін.
-- ---------------------------------------------------------------------------
begin;

drop policy "Read subscriptions (authenticated users only)" on public.settlement_subscription;
drop policy "Allow update auth" on public.settlement_subscription;
create policy subscription_select_own_or_staff on public.settlement_subscription
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));
create policy subscription_update_admin on public.settlement_subscription
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

commit;

-- ---------------------------------------------------------------------------
-- 7. Токени прив'язки Telegram були відкриті — гасимо. Хто ще не підключив
--    бота, отримає нове посилання кнопкою на сторінці повідомлень.
-- ---------------------------------------------------------------------------
update public.profiles set telegram_link_token = null where telegram_link_token is not null;
