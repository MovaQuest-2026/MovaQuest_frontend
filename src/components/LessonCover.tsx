import { useState } from 'react'
import { savedFrame } from '../features/player/video/preloadVideo'

interface LessonCoverProps {
  className: string
  /** Файлове відео уроку: якщо його перший кадр уже збережено (стрічка передзавантажила це відео), він і є обкладинкою. */
  video?: string
  /** Картинка-обкладинка з каталогу, коли кадру ще немає. */
  cover?: string
}

/** Обкладинка картки уроку: збережений перший кадр відео, інакше `cover`, інакше порожній блок того ж розміру. */
export function LessonCover({ className, video, cover }: LessonCoverProps) {
  const [failed, setFailed] = useState(false)
  const src = (video && savedFrame(video)) || cover
  if (failed || !src) return <div className={className} aria-hidden="true" />
  return <img className={className} src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
}
