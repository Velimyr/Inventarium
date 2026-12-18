-- Повертає доступи, які були до 2026-12-18_close_access.sql (блоки 1–6).
-- Погашені токени Telegram (блок 7) не відновлюються.

begin;

-- 6
drop policy if exists subscription_select_own_or_staff on public.settlement_subscription;
drop policy if exists subscription_update_admin on public.settlement_subscription;
drop policy if exists "Read subscriptions (authenticated users only)" on public.settlement_subscription;
drop policy if exists "Allow update auth" on public.settlement_subscription;
create policy "Read subscriptions (authenticated users only)" on public.settlement_subscription for select to authenticated using (true);
create policy "Allow update auth" on public.settlement_subscription for update to authenticated using (true) with check (true);

-- 5
drop policy if exists messages_insert_admin on public.messages;
drop policy if exists "insert messages for authenticated users" on public.messages;
create policy "insert messages for authenticated users" on public.messages for insert with check (auth.uid() is not null);

drop policy if exists "Enable insert for authenticated users only" on public.records_vector;
drop policy if exists "Enable update access for all users" on public.records_vector;
create policy "Enable insert for authenticated users only" on public.records_vector for insert to authenticated with check (true);
create policy "Enable update access for all users" on public.records_vector for update using (true) with check (true);

drop policy if exists records_notidentify_points_update_own_or_admin on public.records_notidentify_points;
drop policy if exists "Enable update access for all users" on public.records_notidentify_points;
create policy "Enable update access for all users" on public.records_notidentify_points for update using (true) with check (true);

drop policy if exists records_notidentify_update_admin on public.records_notidentify;
drop policy if exists "Enable update access for all users" on public.records_notidentify;
create policy "Enable update access for all users" on public.records_notidentify for update using (true) with check (true);

drop policy if exists records_unverified_update_own_or_admin on public.records_unverified;
drop policy if exists "Update rows" on public.records_unverified;
create policy "Update rows" on public.records_unverified for update to authenticated using (true) with check (true);

drop policy if exists records_edit_delete_admin on public.records_edit;
drop policy if exists "Enable delete for users based on user_id" on public.records_edit;
create policy "Enable delete for users based on user_id" on public.records_edit for delete to authenticated using (true);

drop policy if exists records_insert_staff on public.records;
drop policy if exists records_update_admin on public.records;
drop policy if exists "Allow insert for authenticated users" on public.records;
drop policy if exists "Users can insert rows with their created_by" on public.records;
drop policy if exists "Users can update their own rows" on public.records;
drop policy if exists "Allow update cobook_transcript" on public.records;
create policy "Allow insert for authenticated users" on public.records for insert to authenticated with check (true);
create policy "Users can insert rows with their created_by" on public.records for insert to authenticated with check (created_by = auth.uid());
create policy "Users can update their own rows" on public.records for update to authenticated using (true);
create policy "Allow update cobook_transcript" on public.records for update using (true) with check (cobook_transcript is not null);

-- 4
grant select on public.records, public.records_edit, public.records_unverified,
  public.records_notidentify, public.records_notidentify_points, public.map_keys to anon;

-- 3
grant execute on function public.link_telegram(uuid, bigint), public.link_telegram(text, bigint),
  public.update_embedding(uuid, public.vector, text) to public, anon, authenticated;
grant execute on function public.karma_user_totals() to anon, authenticated;

-- 2
grant all on public.admin_users to anon;
drop policy if exists admin_users_select_staff on public.admin_users;
drop policy if exists "Enable read access for all users" on public.admin_users;
create policy "Enable read access for all users" on public.admin_users for select using (true);
drop policy if exists records_unverified_delete_staff on public.records_unverified;
drop policy if exists "Allow admin delete" on public.records_unverified;
create policy "Allow admin delete" on public.records_unverified for delete
  using (auth.uid() in (select admin_users.id from public.admin_users));
drop policy if exists app_settings_write on public.app_settings;
create policy app_settings_write on public.app_settings for all
  using (exists (select 1 from public.admin_users a where a.id = auth.uid() and a.role = 'admin'))
  with check (exists (select 1 from public.admin_users a where a.id = auth.uid() and a.role = 'admin'));

-- 1
grant all on public.profiles to anon;
grant update on public.profiles to authenticated;
drop policy if exists profiles_select_own_or_admin on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists "Enable read access for all users" on public.profiles;
drop policy if exists "Enable insert access for all users" on public.profiles;
create policy "Enable read access for all users" on public.profiles for select using (true);
create policy "Enable insert access for all users" on public.profiles for insert with check (true);

commit;
