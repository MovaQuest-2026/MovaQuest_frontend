import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useUserStore } from '../../store/useUserStore'
import { feedReviewDue, reviewRouteState } from './feedReview'
import { getDueReview, type DueReview } from './getDueReview'
import { REVIEW_EVERY_LESSONS } from './schedule'

vi.mock('./getDueReview', () => ({ getDueReview: vi.fn() }))

describe('feed review trigger', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    useUserStore.setState({ lessonsSinceReview: 0, account: { id: 'a', name: 'Ana', email: 'a@example.com' }, learnedWords: {} })
  })

  it('counts both feed directions but not the same lesson', async () => {
    expect(await feedReviewDue('a', 'a')).toBe(false)
    expect(useUserStore.getState().lessonsSinceReview).toBe(0)
    await feedReviewDue('a', 'b')
    await feedReviewDue('b', 'a')
    expect(useUserStore.getState().lessonsSinceReview).toBe(2)
    expect(getDueReview).not.toHaveBeenCalled()
  })

  it('inserts a due review at the threshold and leaves resetting to the shown screen', async () => {
    useUserStore.setState({ lessonsSinceReview: REVIEW_EVERY_LESSONS - 1 })
    vi.mocked(getDueReview).mockResolvedValue({} as DueReview)
    expect(await feedReviewDue('a', 'b')).toBe(true)
    expect(useUserStore.getState().lessonsSinceReview).toBe(REVIEW_EVERY_LESSONS)
  })

  it('resets at the threshold without a review for guests and empty dictionaries', async () => {
    useUserStore.setState({ lessonsSinceReview: REVIEW_EVERY_LESSONS - 1, account: null })
    expect(await feedReviewDue('a', 'b')).toBe(false)
    expect(getDueReview).not.toHaveBeenCalled()
    expect(useUserStore.getState().lessonsSinceReview).toBe(0)
    useUserStore.setState({ lessonsSinceReview: REVIEW_EVERY_LESSONS - 1, account: { id: 'a', name: 'Ana', email: 'a@example.com' } })
    vi.mocked(getDueReview).mockResolvedValue(null)
    expect(await feedReviewDue('a', 'b')).toBe(false)
    expect(useUserStore.getState().lessonsSinceReview).toBe(0)
  })

  it('logs lookup failures and continues the feed without retrying', async () => {
    useUserStore.setState({ lessonsSinceReview: REVIEW_EVERY_LESSONS - 1 })
    vi.mocked(getDueReview).mockRejectedValue(new Error('offline'))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await feedReviewDue('a', 'b')).toBe(false)
    expect(warn).toHaveBeenCalledOnce()
    expect(getDueReview).toHaveBeenCalledOnce()
    expect(useUserStore.getState().lessonsSinceReview).toBe(0)
    warn.mockRestore()
  })

  it('validates direct route state', () => {
    for (const invalid of [null, {}, { next: '/auth', enter: 'next' }, { next: 'cafe', enter: 'invalid' }]) {
      expect(reviewRouteState(invalid)).toBeNull()
    }
    expect(reviewRouteState({ next: 'cafe', enter: 'prev' })).toEqual({ next: 'cafe', enter: 'prev' })
  })
})
