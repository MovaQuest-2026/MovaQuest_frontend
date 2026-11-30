import { useUserStore } from '../../store/useUserStore'
import type { FeedDirection } from '../player/useLessonFeed'
import { getDueReview } from './getDueReview'
import { REVIEW_EVERY_LESSONS } from './schedule'

export async function feedReviewDue(current: string, target: string): Promise<boolean> {
  if (current === target) return false
  const user = useUserStore.getState()
  const count = user.lessonsSinceReview + 1
  useUserStore.setState({ lessonsSinceReview: count })
  if (count < REVIEW_EVERY_LESSONS) return false
  if (user.account) {
    try {
      const due = await getDueReview(user.account.id, user.learnedWords)
      if (useUserStore.getState().account?.id !== user.account.id) return false
      if (due) return true
    } catch (error) {
      console.warn('Review lookup failed; continuing the feed', error)
    }
  }
  useUserStore.setState({ lessonsSinceReview: 0 })
  return false
}

export function reviewRouteState(state: unknown): { next: string; enter: FeedDirection } | null {
  if (!state || typeof state !== 'object' || !('next' in state) || !('enter' in state)) return null
  return typeof state.next === 'string' && /^[a-zA-Z0-9_-]+$/.test(state.next) && (state.enter === 'next' || state.enter === 'prev')
    ? { next: state.next, enter: state.enter }
    : null
}
