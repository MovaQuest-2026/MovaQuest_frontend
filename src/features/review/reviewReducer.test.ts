import { describe, expect, it } from 'vitest'
import { initialReviewState, reviewReducer } from './reviewReducer'

describe('reviewReducer', () => {
  it('allows one retry, ignores silence, and reveals after the second miss', () => {
    const retry = reviewReducer(initialReviewState, { type: 'answer', verdict: 'wrong' })
    expect(retry).toEqual({ attempts: 1, verdict: 'wrong', result: null })
    const silence = reviewReducer(retry, { type: 'answer', verdict: 'unclear' })
    expect(silence).toEqual({ attempts: 1, verdict: 'unclear', result: null })
    expect(reviewReducer(silence, { type: 'answer', verdict: 'wrong' }).result).toBe('wrong')
  })

  it('accepts a correct retry and ignores late verdicts after success or skipping', () => {
    const retry = reviewReducer(initialReviewState, { type: 'answer', verdict: 'wrong' })
    expect(reviewReducer(retry, { type: 'answer', verdict: 'correct' }).result).toBe('correct')
    const skipped = reviewReducer(retry, { type: 'skip' })
    expect(skipped.result).toBe('skipped')
    expect(reviewReducer(skipped, { type: 'answer', verdict: 'correct' })).toBe(skipped)
    const correct = reviewReducer(initialReviewState, { type: 'answer', verdict: 'correct' })
    expect(reviewReducer(correct, { type: 'skip' })).toBe(correct)
  })
})
