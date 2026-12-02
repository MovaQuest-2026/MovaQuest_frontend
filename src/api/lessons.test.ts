import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { normalize } from '../lib/matchAnswer'
import { getLesson } from './getLesson'
import { getLatestLessonId, getLessons, resetLessonsCache, sortByAddedAt } from './getLessons'

beforeEach(() => {
  resetLessonsCache()
  vi.stubEnv('VITE_MOCK_LESSONS', 'true')
})

afterEach(() => {
  resetLessonsCache()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const PLAYABLE = [
  'breaking-bad',
  'shrek-burro',
  'office-espanol',
  'trabalenguas',
  'el-cliente',
  'food-quiz',
  'picture-words',
  'words-quiz',
  'haz-tu-tarea',
  'cafe-madrid',
  'metro-tips',
  'hola-lucia',
]

describe('lessons api', () => {
  it('lists the catalog: playable videos and one stub', async () => {
    const list = await getLessons()
    expect(list.map((l) => l.id)).toEqual([...PLAYABLE, 'tiktok-street'])
    expect(list.filter((l) => l.comingSoon).map((l) => l.id)).toEqual(['tiktok-street'])
  })

  it.each(PLAYABLE)('loads %s with consistent cues and gaps', async (id) => {
    const lesson = await getLesson(id)
    expect(lesson.id).toBe(id)
    expect(lesson.gaps.length).toBeGreaterThan(0)
    // Назва й опис є всіма мовами інтерфейсу, зокрема іспанською.
    for (const text of [lesson.title, lesson.description]) {
      expect(text.en && text.uk && text.es).toBeTruthy()
    }
    if (lesson.video.type === 'file') expect(lesson.video.src).toBe(`/clips/${id}/video.mp4`)

    for (const cue of lesson.cues) {
      expect(cue.end).toBeGreaterThan(cue.start)
      expect(cue.end).toBeLessThanOrEqual(lesson.durationSec)
      // Субтитри можна вмикати мовою інтерфейсу: кожен рядок має переклад.
      expect(cue.tr?.en?.trim()).toBeTruthy()
      expect(cue.tr?.uk?.trim()).toBeTruthy()
    }

    const ids = new Set<string>()
    let prev = 0
    for (const gap of lesson.gaps) {
      expect(ids.has(gap.id)).toBe(false)
      ids.add(gap.id)
      expect(gap.pauseAt).toBeGreaterThan(prev)
      expect(gap.pauseAt).toBeLessThan(lesson.durationSec)
      expect(gap.maxAttempts).toBeGreaterThanOrEqual(1)
      prev = gap.pauseAt
      for (const a of gap.accept ?? []) expect(a).toBe(normalize(a))

      // Субтитр, видимий у момент паузи, не має підказувати відповідь.
      const answer = normalize(gap.answer)
      const visible = lesson.cues.filter((c) => c.start < gap.pauseAt && c.end >= gap.pauseAt - 0.01)
      for (const cue of visible) expect(` ${normalize(cue.es)} `).not.toContain(` ${answer} `)
    }
  })

  it('puts pinned and then the newest lessons first and opens the pinned one', async () => {
    const card = (id: string, addedAt?: string, pinned?: boolean) => ({ id, addedAt, pinned }) as never
    expect(sortByAddedAt([card('old', '2026-01-01'), card('none'), card('a', '2026-02-01'), card('b', '2026-02-01')]).map((l: { id: string }) => l.id)).toEqual(['a', 'b', 'old', 'none'])
    expect(sortByAddedAt([card('new', '2026-03-01'), card('pin', '2026-01-01', true), card('a', '2026-02-01')]).map((l: { id: string }) => l.id)).toEqual(['pin', 'new', 'a'])
    expect(await getLatestLessonId()).toBe('breaking-bad')
  })

  it('rejects an unknown lesson id', async () => {
    await expect(getLesson('nope')).rejects.toThrow('Unknown lesson: nope')
  })
})

const backendLesson = {
  id: 'breaking-bad',
  title: { es: 'Título', en: 'Title', uk: 'Назва' },
  description: { es: 'Descripción', en: 'Description', uk: 'Опис' },
  level: 'A2',
  durationSec: 30,
  cover: '/clips/breaking-bad/cover.jpg',
  addedAt: '2026-01-01',
  pinned: false,
  comingSoon: false,
  videoUrl: '/api/v1/content/videos/breaking-bad.mp4',
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

describe('backend lesson catalog', () => {
  beforeEach(() => vi.stubEnv('VITE_MOCK_LESSONS', 'false'))

  it('maps every entry, preserves cover paths, and sorts pinned first and undated last', async () => {
    const fetch = vi.fn().mockResolvedValue(json([
      { ...backendLesson, id: 'undated', durationSec: null, addedAt: null, videoUrl: null, cover: null },
      backendLesson,
      { ...backendLesson, id: 'new', addedAt: '2026-02-01' },
      { ...backendLesson, id: 'pinned', pinned: true },
      { ...backendLesson, id: 'soon', comingSoon: true, addedAt: '2026-02-01' },
    ]))
    vi.stubGlobal('fetch', fetch)

    const list = await getLessons()
    expect(list.map((l) => l.id)).toEqual(['pinned', 'new', 'soon', 'breaking-bad', 'undated'])
    expect(list[3]).toEqual(backendLesson)
    expect(list[4]).toEqual({
      ...backendLesson,
      id: 'undated',
      durationSec: undefined,
      addedAt: undefined,
      videoUrl: undefined,
      cover: '',
    })
    expect(fetch).toHaveBeenCalledWith('/api/v1/content/lessons', expect.objectContaining({
      method: 'GET', credentials: 'same-origin',
    }))
    expect(await getLatestLessonId()).toBe('pinned')
  })

  it('shares in-flight and resolved catalog requests', async () => {
    let respond!: (response: Response) => void
    const fetch = vi.fn(() => new Promise<Response>((resolve) => { respond = resolve }))
    vi.stubGlobal('fetch', fetch)

    const first = getLessons()
    expect(getLessons()).toBe(first)
    respond(json([backendLesson]))
    expect(await first).toEqual([backendLesson])
    expect(getLessons()).toBe(first)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('overrides file video URLs while keeping the local lesson data unchanged', async () => {
    vi.stubEnv('VITE_MOCK_LESSONS', 'true')
    const bundled = await getLesson('breaking-bad')
    vi.stubEnv('VITE_MOCK_LESSONS', 'false')
    const fetch = vi.fn().mockResolvedValue(json([backendLesson]))
    vi.stubGlobal('fetch', fetch)

    expect(await getLesson('breaking-bad')).toEqual({
      ...bundled,
      video: { ...bundled.video, src: backendLesson.videoUrl },
    })
    vi.stubEnv('VITE_MOCK_LESSONS', 'true')
    expect(await getLesson('breaking-bad')).toEqual(bundled)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it.each(['missing entry', 'null video URL'])('keeps the bundled video with %s', async (scenario) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json([
      { ...backendLesson, id: scenario === 'missing entry' ? 'other' : 'breaking-bad', videoUrl: null },
    ])))
    const lesson = await getLesson('breaking-bad')
    expect(lesson.video).toEqual({ type: 'file', src: '/clips/breaking-bad/video.mp4' })
  })

  it.each(['network', '404', '500', '503', 'invalid JSON', 'empty'])('falls back after %s and retries later', async (failure) => {
    const fetch = vi.fn()
    if (failure === 'network') fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    else if (failure === 'invalid JSON') fetch.mockResolvedValueOnce(new Response('invalid JSON'))
    else if (failure === 'empty') fetch.mockResolvedValueOnce(json([]))
    else fetch.mockResolvedValueOnce(json({ detail: 'Unavailable' }, Number(failure)))
    fetch.mockResolvedValueOnce(json([backendLesson]))
    vi.stubGlobal('fetch', fetch)

    const list = await getLessons()
    expect(list.map((l) => l.id)).toEqual([...PLAYABLE, 'tiktok-street'])
    expect(await getLessons()).toEqual([backendLesson])
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('reads the mock switch at call time even with a cached backend catalog', async () => {
    const fetch = vi.fn().mockResolvedValue(json([backendLesson]))
    vi.stubGlobal('fetch', fetch)
    await getLessons()
    vi.stubEnv('VITE_MOCK_LESSONS', 'true')
    expect((await getLessons()).map((l) => l.id)).toEqual([...PLAYABLE, 'tiktok-street'])
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
