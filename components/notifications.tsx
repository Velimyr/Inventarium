import { postApi } from '../lib/apiClient'
import type { MessageType } from '../lib/messageUtils'
import type { AdminEvent } from '../lib/server/adminEvents'

interface SendNotificationParams {
    toUserId: string
    messageType: MessageType
    messageText: string
}

/**
 * Сповіщення користувачу від модератора: у /messages і в Telegram (якщо
 * підключено). Відправника сервер визначає за токеном входу.
 */
export async function sendNotification(
    params: SendNotificationParams
): Promise<{ success: boolean; error?: string }> {
    try {
        const { ok, data } = await postApi('/api/notify', params)
        if (ok) return { success: true }

        const error = data?.error || 'Не вдалося надіслати сповіщення'
        console.error('Помилка сповіщення:', error)
        return { success: false, error }
    } catch (error) {
        console.error('Неочікувана помилка:', error)
        return { success: false, error: 'Неочікувана помилка' }
    }
}

/**
 * Сповіщає адмінів про щойно створений рядок (інвентар, правку, ключ).
 * Працює і без входу. Помилка лише логується: сам рядок уже збережено.
 */
export async function notifyAdmins(event: AdminEvent, id: string, siblings = 0): Promise<void> {
    try {
        const { ok, data } = await postApi('/api/notify', { event, id, siblings })
        if (!ok) console.error('Не вдалося сповістити адмінів:', data?.error)
    } catch (error) {
        console.error('Не вдалося сповістити адмінів:', error)
    }
}
