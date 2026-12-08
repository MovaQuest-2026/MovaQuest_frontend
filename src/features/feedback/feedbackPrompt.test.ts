import { beforeEach, describe, expect, it } from 'vitest'
import { useUserStore } from '../../store/useUserStore'
import { countFeedSwipe, FEEDBACK_AFTER_SWIPES, feedbackDue } from './feedbackPrompt'

describe('feedback prompt', () => {
  beforeEach(() => useUserStore.setState({ feedSwipes: 0, feedbackAsked: false }))

  it('becomes due after the fifth swipe to another video and stops counting', () => {
    countFeedSwipe('a', 'a')
    for (let i = 0; i < FEEDBACK_AFTER_SWIPES - 1; i++) countFeedSwipe('a', 'b')
    expect(feedbackDue(useUserStore.getState())).toBe(false)
    countFeedSwipe('b', 'a')
    countFeedSwipe('a', 'b')
    expect(useUserStore.getState().feedSwipes).toBe(FEEDBACK_AFTER_SWIPES)
    expect(feedbackDue(useUserStore.getState())).toBe(true)
  })

  it('is asked only once', () => {
    useUserStore.setState({ feedSwipes: FEEDBACK_AFTER_SWIPES, feedbackAsked: true })
    expect(feedbackDue(useUserStore.getState())).toBe(false)
  })
})
