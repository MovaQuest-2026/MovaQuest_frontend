import type { Lesson } from '../types/lesson'
import { apiFetch, within } from './http'

// Вбудований мок лише для VITE_MOCK_LESSONS=true (тести, розробка без мережі).
const bundled = import.meta.glob<Lesson>(['../mocks/lessons/*.json', '!../mocks/lessons/index.json'], {
  import: 'default',
})

const cache = new Map<string, Promise<Lesson>>()

async function loadBundledLesson(lessonId: string): Promise<Lesson> {
  const load = bundled[`../mocks/lessons/${lessonId}.json`]
  if (!load) throw new Error(`Unknown lesson: ${lessonId}`)
  return load()
}

async function loadBackendLesson(lessonId: string): Promise<Lesson> {
  const remote = await apiFetch<Partial<Lesson> & { videoUrl?: string | null }>(`/content/lessons/${encodeURIComponent(lessonId)}`)
  // shortcut: для старих уроків бекенд віддає лише картку (без video, cues, gaps), тоді беремо їх із вбудованого JSON;
  // прибрати, коли бекенд віддаватиме повні дані для всіх уроків.
  const lesson = remote.video && remote.cues && remote.gaps
    ? remote as Lesson & { videoUrl?: string | null }
    : { ...await loadBundledLesson(lessonId), videoUrl: remote.videoUrl }
  // videoUrl відносний (/api/v1/content/videos/...): лишаємо його same-origin, /api/* проксіює vercel.json,
  // бо CSP media-src дозволяє лише 'self'.
  if (lesson.video?.type === 'file' && lesson.videoUrl) return { ...lesson, video: { ...lesson.video, src: lesson.videoUrl } }
  return lesson
}

/** Урок, вбудований у білд, не чекає сплячого бекенду (і не ламається, якщо бекенд його не знає). */
async function loadLesson(lessonId: string): Promise<Lesson> {
  const remote = loadBackendLesson(lessonId)
  if (!bundled[`../mocks/lessons/${lessonId}.json`]) return remote
  return (await within(remote.catch(() => undefined))) ?? loadBundledLesson(lessonId)
}

export function getLesson(lessonId: string): Promise<Lesson> {
  if (import.meta.env.VITE_MOCK_LESSONS === 'true') return loadBundledLesson(lessonId)
  let hit = cache.get(lessonId)
  if (!hit) {
    hit = loadLesson(lessonId)
    hit.catch(() => cache.delete(lessonId))
    cache.set(lessonId, hit)
  }
  return hit
}

export function resetLessonCache(): void {
  cache.clear()
}
