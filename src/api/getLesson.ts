import type { Lesson } from '../types/lesson'
import { apiFetch } from './http'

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
  const lesson = await apiFetch<Lesson & { videoUrl?: string | null }>(`/content/lessons/${encodeURIComponent(lessonId)}`)
  // videoUrl відносний (/api/v1/content/videos/...): лишаємо його same-origin, /api/* проксіює vercel.json,
  // бо CSP media-src дозволяє лише 'self'.
  if (lesson.video?.type === 'file' && lesson.videoUrl) return { ...lesson, video: { ...lesson.video, src: lesson.videoUrl } }
  return lesson
}

export function getLesson(lessonId: string): Promise<Lesson> {
  if (import.meta.env.VITE_MOCK_LESSONS === 'true') return loadBundledLesson(lessonId)
  let hit = cache.get(lessonId)
  if (!hit) {
    hit = loadBackendLesson(lessonId)
    hit.catch(() => cache.delete(lessonId))
    cache.set(lessonId, hit)
  }
  return hit
}

export function resetLessonCache(): void {
  cache.clear()
}
