import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
  vi.resetModules()
})

it('resolves a real due gap, accepts its answer, saves practice once, and schedules it out of the due pool', async () => {
  vi.stubEnv('VITE_MOCK_PROGRESS', 'true')
  vi.stubEnv('VITE_MOCK_LESSONS', 'true')
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-30T12:00:00Z'))
  const { getLesson } = await import('../../api/getLesson')
  const { getDueReview } = await import('./getDueReview')
  const { practiceWords } = await import('../../api/dictionary')
  const { evaluateTypedAnswer } = await import('../../api/evaluateAnswer')
  const { readTable, writeTable } = await import('../../api/mockDb')
  const { reviewReducer, initialReviewState } = await import('./reviewReducer')
  const lesson = await getLesson('cafe-madrid')
  const gap = lesson.gaps[0]
  const accountId = 'review-integration'
  const learnedWords = { [lesson.id]: [gap.id] }
  writeTable('learned_words', [{ accountId, lessonId: lesson.id, gapId: gap.id }])
  writeTable('word_practice', [{ accountId, lessonId: lesson.id, gapId: gap.id, practiceCount: 1, lastPracticedAt: '2026-11-20T12:00:00Z' }])
  const due = await getDueReview(accountId, learnedWords)
  expect(due?.gap.answer).toBe(gap.answer)
  const correct = reviewReducer(initialReviewState, { type: 'answer', verdict: evaluateTypedAnswer(gap, gap.answer) })
  expect(correct.result).toBe('correct')
  await practiceWords(accountId, [{ lessonId: lesson.id, gapId: gap.id }], true)
  expect(readTable<{ practiceCount: number }>('word_practice')[0].practiceCount).toBe(2)
  expect(await getDueReview(accountId, learnedWords)).toBeNull()
  vi.advanceTimersByTime(7 * 86_400_000)
  expect((await getDueReview(accountId, learnedWords))?.entry.gapId).toBe(gap.id)
})
