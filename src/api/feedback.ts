import { apiFetch } from './http'
import { toBackendEvent } from './analytics'
import { useUserStore } from '../store/useUserStore'

export const FEEDBACK_MAX_LENGTH = 1000
export const FEEDBACK_RATINGS = [1, 2, 3, 4, 5] as const

export interface Feedback {
  rating: number
  message: string
  source: 'feed' | 'profile'
  lessonId?: string
}

/**
 * Окремого ендпоінта відгуків у бекенді немає: відгук іде подією `feedback_submitted` у POST /marketing/events
 * (видно в SQLAdmin). Користувач надсилає його сам, тож шлемо незалежно від згоди на аналітику
 * і без sanitize (той обрізає рядки до 100 символів). Помилки кидаємо, щоб вікно показало їх.
 */
export async function sendFeedback({ rating, message, source, lessonId }: Feedback): Promise<void> {
  const body = toBackendEvent('feedback_submitted', {
    ui_language: useUserStore.getState().interfaceLanguage,
    rating,
    message: message.trim().slice(0, FEEDBACK_MAX_LENGTH),
    source,
    lesson_id: lessonId ?? null,
    app_version: (import.meta.env.VITE_APP_VERSION as string | undefined) ?? '0.0.0',
  })
  await apiFetch('/marketing/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}
