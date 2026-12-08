import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { normalize } from '../lib/matchAnswer'
import { getLesson, resetLessonCache } from './getLesson'
import { getLatestLessonId, getLessons, resetLessonsCache, sortByAddedAt } from './getLessons'
import { BACKEND_WAIT_MS } from './http'

beforeEach(() => {
  resetLessonsCache()
  resetLessonCache()
  vi.stubEnv('VITE_MOCK_LESSONS', 'true')
})

afterEach(() => {
  resetLessonsCache()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const PLAYABLE = [
  'shrek-burro',
  'office-espanol',
  'trabalenguas',
  'el-cliente',
  'breaking-bad',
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

  it('puts the newest lessons first and opens the newest one', async () => {
    const card = (id: string, addedAt?: string) => ({ id, addedAt }) as never
    expect(sortByAddedAt([card('old', '2026-01-01'), card('none'), card('a', '2026-02-01'), card('b', '2026-02-01')]).map((l: { id: string }) => l.id)).toEqual(['a', 'b', 'old', 'none'])
    expect(await getLatestLessonId()).toBe('shrek-burro')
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
  comingSoon: false,
  videoUrl: '/api/v1/content/videos/breaking-bad.mp4',
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

describe('backend lesson catalog', () => {
  beforeEach(() => vi.stubEnv('VITE_MOCK_LESSONS', 'false'))

  it('maps every entry, preserves cover paths, and sorts newest first and undated last', async () => {
    const fetch = vi.fn().mockResolvedValue(json([
      { ...backendLesson, id: 'undated', durationSec: null, addedAt: null, videoUrl: null, cover: null },
      backendLesson,
      { ...backendLesson, id: 'new', addedAt: '2026-02-01' },
      { ...backendLesson, id: 'newest', addedAt: '2026-03-01' },
      { ...backendLesson, id: 'soon', comingSoon: true, addedAt: '2026-02-01' },
    ]))
    vi.stubGlobal('fetch', fetch)

    const list = await getLessons()
    expect(list.map((l) => l.id)).toEqual(['newest', 'new', 'soon', 'breaking-bad', 'undated'])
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
    expect(await getLatestLessonId()).toBe('newest')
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

  it('loads the full lesson from the detail endpoint and plays videoUrl same-origin', async () => {
    const detail = {
      ...backendLesson,
      id: 'spanish-clip-001',
      videoUrl: '/api/v1/content/videos/spanish-clip-001.mp4',
      targetLanguage: 'es',
      video: { type: 'file', src: '/old.mp4' },
      cues: [{ start: 0.1, end: 7.6, es: 'porque', tr: { en: 'because', uk: 'тому що' } }],
      gaps: [{ id: 'porque', kind: 'quiz', pauseAt: 7.5, context: '___', options: ['porque'], answer: 'porque', accept: [], translation: { en: 'because', uk: 'тому що' }, maxAttempts: 3 }],
    }
    const fetch = vi.fn().mockResolvedValue(json(detail))
    vi.stubGlobal('fetch', fetch)

    const lesson = await getLesson('spanish-clip-001')
    expect(lesson).toEqual({ ...detail, video: { type: 'file', src: detail.videoUrl } })
    expect(fetch).toHaveBeenCalledWith('/api/v1/content/lessons/spanish-clip-001', expect.objectContaining({ method: 'GET' }))
    expect(await getLesson('spanish-clip-001')).toBe(lesson)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('falls back to the bundled lesson when the backend returns only the card', async () => {
    vi.stubEnv('VITE_MOCK_LESSONS', 'true')
    const bundled = await getLesson('breaking-bad')
    vi.stubEnv('VITE_MOCK_LESSONS', 'false')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(backendLesson)))
    const lesson = await getLesson('breaking-bad')
    expect(lesson.gaps).toEqual(bundled.gaps)
    expect(lesson.video).toEqual({ type: 'file', src: backendLesson.videoUrl })
  })

  it('retries a lesson after a failed request', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(json({ detail: 'Not found' }, 404))
      .mockResolvedValueOnce(json({ ...backendLesson, id: 'x', video: { type: 'file', src: '/v.mp4' }, cues: [], gaps: [] }))
    vi.stubGlobal('fetch', fetch)
    await expect(getLesson('x')).rejects.toThrow()
    expect((await getLesson('x')).video).toEqual({ type: 'file', src: backendLesson.videoUrl })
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

  it('starts from the bundled catalog while the backend wakes up, then adds the backend one', async () => {
    vi.useFakeTimers()
    let respond!: (response: Response) => void
    const fetch = vi.fn(() => new Promise<Response>((resolve) => { respond = resolve }))
    vi.stubGlobal('fetch', fetch)

    const first = getLessons()
    await vi.advanceTimersByTimeAsync(BACKEND_WAIT_MS)
    expect((await first).map((l) => l.id)).toEqual([...PLAYABLE, 'tiktok-street'])
    respond(json([{ ...backendLesson, id: 'fresh', addedAt: '2026-12-01' }]))
    await vi.runAllTimersAsync()
    vi.useRealTimers()
    // Каталог бекенду першим, а вбудовані уроки лишаються, щоб уже відкритий не випав зі стрічки.
    expect((await getLessons()).map((l) => l.id)).toEqual(['fresh', ...PLAYABLE, 'tiktok-street'])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('opens bundled lessons without waiting for a sleeping backend, and waits only once', async () => {
    vi.useFakeTimers()
    const pending: ((r: Response) => void)[] = []
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { pending.push(resolve) })))
    const lesson = getLesson('shrek-burro')
    await vi.advanceTimersByTimeAsync(BACKEND_WAIT_MS)
    vi.useRealTimers()
    expect((await lesson).id).toBe('shrek-burro')
    // Бекенд уже не встиг: наступний вбудований урок не чекає таймауту.
    expect((await getLesson('office-espanol')).id).toBe('office-espanol')
    // Бекенд прокинувся: знову чекаємо його відповіді.
    for (const resolve of pending) resolve(json({ detail: 'Not found' }, 404))
  })

  it('uses the bundled lesson when the backend does not know it', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ detail: 'Not found' }, 404)))
    expect((await getLesson('breaking-bad')).id).toBe('breaking-bad')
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
