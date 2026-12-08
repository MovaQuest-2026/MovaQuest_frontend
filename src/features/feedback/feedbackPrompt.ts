import { trackEvent } from '../../api/analytics'
import { useUserStore } from '../../store/useUserStore'

/** Після стількох гортань стрічки один раз просимо відгук. */
export const FEEDBACK_AFTER_SWIPES = 5

/** Свайп на інше відео. Рахуємо лише до порога: далі лічильник не потрібен. */
export function countFeedSwipe(current: string, target: string) {
  const { feedSwipes } = useUserStore.getState()
  if (current === target || feedSwipes >= FEEDBACK_AFTER_SWIPES) return
  useUserStore.setState({ feedSwipes: feedSwipes + 1 })
  if (feedSwipes + 1 === FEEDBACK_AFTER_SWIPES) trackEvent('videos_watched_5')
}

export const feedbackDue = (s: { feedSwipes: number; feedbackAsked: boolean }) =>
  !s.feedbackAsked && s.feedSwipes >= FEEDBACK_AFTER_SWIPES
