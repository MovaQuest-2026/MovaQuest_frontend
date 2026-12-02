import type { Verdict } from '../../lib/matchAnswer'

export interface ReviewState {
  attempts: number
  verdict: Verdict | null
  result: 'correct' | 'wrong' | 'skipped' | null
}

export const initialReviewState: ReviewState = { attempts: 0, verdict: null, result: null }

export function reviewReducer(state: ReviewState, action: { type: 'answer'; verdict: Verdict } | { type: 'skip' }): ReviewState {
  if (state.result) return state
  if (action.type === 'skip') return { ...state, result: 'skipped' }
  const { verdict } = action
  const attempts = state.attempts + (verdict === 'unclear' ? 0 : 1)
  return { attempts, verdict, result: verdict === 'correct' ? 'correct' : attempts >= 2 ? 'wrong' : null }
}
