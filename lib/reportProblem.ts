import type { SupabaseClient } from '@supabase/supabase-js';
import { getAppSetting, REPORT_ADD_PROBLEMS } from './appSettings';
import { postApi } from './apiClient';

interface ReportAddProblemParams {
  supabase: SupabaseClient;
  source: string;
  reason: string;
  email?: string | null;
  formData: any;
}

/**
 * Звіт адмінам про невдачу додавання інвентаря, під прапорцем
 * report_add_problems. Надсилає його сервер (/api/report-add-problem): він
 * повторно звіряє прапорець і знає адмінів та їхні чати.
 *
 * Fire-and-forget: викликається без await, помилки лише логуються, UX не блокує.
 */
export async function reportAddProblem({
  supabase,
  source,
  reason,
  email,
  formData,
}: ReportAddProblemParams): Promise<void> {
  try {
    const enabled = await getAppSetting(supabase, REPORT_ADD_PROBLEMS, false);
    if (enabled !== true) return;

    const { ok, status } = await postApi('/api/report-add-problem', {
      source,
      reason,
      email: email ?? null,
      formData,
    });
    if (!ok) console.error('Не вдалося надіслати звіт адмінам:', status);
  } catch (e) {
    console.error('reportAddProblem error:', e);
  }
}
