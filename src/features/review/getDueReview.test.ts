import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getDictionary } from '../../api/dictionary'
import { getLesson } from '../../api/getLesson'
import { getDueReview } from './getDueReview'

vi.mock('../../api/dictionary', () => ({ getDictionary: vi.fn() }))
vi.mock('../../api/getLesson', () => ({ getLesson: vi.fn() }))

describe('getDueReview', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(getDictionary).mockResolvedValue({ items: [], total: 0, updatedAt: null })
  })

  it('skips removed lessons and gaps, then resolves the next valid word', async () => {
    const lesson = { id: 'valid', title: { en: 'Cafe', uk: 'Кафе' }, gaps: [{ id: 'gap', answer: 'hola' }] }
    vi.mocked(getLesson).mockImplementation(async (id) => {
      if (id === 'removed') throw new Error('Unknown lesson: removed')
      return lesson as Awaited<ReturnType<typeof getLesson>>
    })
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const review = await getDueReview('a', { removed: ['gone'], valid: ['gone', 'gap'] })
    expect(review).toMatchObject({ entry: { lessonId: 'valid', gapId: 'gap' }, gap: { answer: 'hola' }, title: lesson.title })
    vi.restoreAllMocks()
  })

  it('propagates dictionary and lesson failures instead of treating them as missing content', async () => {
    vi.mocked(getDictionary).mockRejectedValueOnce(new Error('network'))
    await expect(getDueReview('a', {})).rejects.toThrow('network')
    vi.mocked(getLesson).mockRejectedValueOnce(new Error('chunk failed'))
    await expect(getDueReview('a', { valid: ['gap'] })).rejects.toThrow('chunk failed')
  })

  it('returns null when no words are due', async () => {
    expect(await getDueReview('a', {})).toBeNull()
    expect(getLesson).not.toHaveBeenCalled()
  })
})
