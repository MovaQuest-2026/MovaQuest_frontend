import type { Lesson } from '../types/lesson'
import { getLessons } from './getLessons'

// Зараз читає мок. Пізніше: GET {API_URL}/api/lessons/{id}.
const lessons = import.meta.glob<Lesson>(['../mocks/lessons/*.json', '!../mocks/lessons/index.json'], {
  import: 'default',
})

export async function getLesson(lessonId: string): Promise<Lesson> {
  const load = lessons[`../mocks/lessons/${lessonId}.json`]
  if (!load) throw new Error(`Unknown lesson: ${lessonId}`)
  const lesson = await load()
  if (lesson.video.type === 'file') {
    const entry = (await getLessons()).find((l) => l.id === lessonId)
    if (entry?.videoUrl) return { ...lesson, video: { ...lesson.video, src: entry.videoUrl } }
  }
  return lesson
}
