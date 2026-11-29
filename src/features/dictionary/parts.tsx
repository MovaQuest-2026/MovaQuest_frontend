import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { WordStatus } from './useDictionary'

const paths = {
  book: (
    <>
      <path d="M12 5.5C8.5 3 4 4 3 4.5v15c2.5-1 6-1 9 1 3-2 6.5-2 9-1v-15c-1-.5-5.5-1.5-9 1Z" />
      <path d="M12 5.5v15" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  volume: (
    <>
      <path d="m11 4-6 5H2v6h3l6 5Z" />
      <path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  back: <path d="M20 12H4m6-6-6 6 6 6" />,
  mic: (
    <>
      <rect x="8" y="2" width="8" height="13" rx="4" />
      <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" />
    </>
  ),
  spark: <path d="m12 2 2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6Z" />,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof paths

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}

export function StatusDot({ status }: { status: WordStatus }) {
  const { t } = useTranslation()
  return (
    <span className={`dict-dot dict-dot--${status}`} role="img" aria-label={t(`dictionary.status.${status}`)}>
      {status === 'learned' && <Icon name="check" size={10} />}
      {status === 'missed' && <Icon name="close" size={10} />}
    </span>
  )
}

const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

export function AudioButton({ text, large = false }: { text: string; large?: boolean }) {
  const { t } = useTranslation()
  if (!canSpeak) return null
  const speak = () => {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'es-ES'
    utterance.rate = 0.85
    window.speechSynthesis.speak(utterance)
  }
  return (
    <button
      type="button"
      className={`dict-audio${large ? ' dict-audio--large' : ''}`}
      aria-label={t('dictionary.audio', { word: text })}
      onClick={speak}
    >
      <Icon name="volume" size={large ? 24 : 18} />
    </button>
  )
}
