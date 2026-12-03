import type { PostHog } from 'posthog-js'
import { useUserStore } from '../store/useUserStore'
import type { Verdict } from '../lib/matchAnswer'
import type { Outcome } from '../types/lesson'
import { apiFetch } from './http'

const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined
// Google Analytics 4: Measurement ID G-XXXXXXXXXX. Без нього або без згоди gtag.js не вантажиться.
const GA_MEASUREMENT_ID = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined
const POSTHOG_HOST =
  (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ??
  'https://us.i.posthog.com'

type EventProps = Record<string, string | number | boolean | null>

// posthog-js вантажиться окремим чанком і лише коли є ключ. Події до завантаження стоять у черзі.
let client: Promise<PostHog | null> | null = null

function getClient(): Promise<PostHog | null> {
  if (!POSTHOG_KEY) return Promise.resolve(null)
  client ??= import('posthog-js')
    .then(({ default: posthog }) => {
      // userId з useUserStore — distinct id. Пізніше його дасть anonymous sign-in.
      const { userId } = useUserStore.getState()
      posthog.init(POSTHOG_KEY, {
        api_host: POSTHOG_HOST,
        bootstrap: { distinctID: userId },
        person_profiles: 'identified_only',
      })
      posthog.identify(userId)
      return posthog
    })
    .catch(() => null)
  return client
}

type Gtag = (...args: unknown[]) => void

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: Gtag
  }
}

// --- Згода (consent_granted). null — ще не питали. До true нічого не вантажимо й не шлемо. ---
const CONSENT_KEY = 'mq-analytics-consent'

export function getAnalyticsConsent(): boolean | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY)
    return v === null ? null : v === 'true'
  } catch {
    return null
  }
}

export function setAnalyticsConsent(granted: boolean) {
  try {
    localStorage.setItem(CONSENT_KEY, String(granted))
  } catch {
    // Без localStorage згода живе лише до перезавантаження: банер покажеться знову.
  }
  if (granted) {
    initializeGA4()
    trackPageView(window.location.pathname) // перший page_view одразу після згоди
  }
}

// --- GA4: gtag.js вантажиться динамічно лише після згоди, idempotent. ---
let initialized = false

export function isAnalyticsInitialized(): boolean {
  return initialized
}

export function initializeGA4() {
  if (initialized || !GA_MEASUREMENT_ID || typeof document === 'undefined' || getAnalyticsConsent() !== true) return
  try {
    initialized = true
    window.dataLayer = window.dataLayer ?? []
    window.gtag = function gtag() {
      // gtag.js чекає саме об'єкт arguments, а не масив.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments)
    }
    window.gtag('js', new Date())
    // SPA: page_view шлемо вручну (trackPageView).
    window.gtag('config', GA_MEASUREMENT_ID, { send_page_view: false })
    if (!document.getElementById('ga4-script')) {
      const script = document.createElement('script')
      script.id = 'ga4-script'
      script.async = true
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`
      document.head.appendChild(script)
    }
  } catch {
    // GA4 не має ламати застосунок.
  }
}

// Під час запуску: зберігаємо UTM і, якщо згода вже є, вмикаємо GA4.
export function initAnalytics() {
  captureUtm()
  initializeGA4()
}

// --- UTM: first-touch, переживає перезапуск (localStorage). Це не персональні дані, тож зберігаємо й без згоди. ---
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'] as const
const UTM_STORAGE_KEY = 'mq-first-touch-utm'

function captureUtm() {
  try {
    if (localStorage.getItem(UTM_STORAGE_KEY)) return
    const q = new URLSearchParams(window.location.search)
    const utm: Record<string, string> = {}
    for (const k of UTM_KEYS) {
      const v = q.get(k)
      if (v) utm[k] = v.slice(0, 100)
    }
    if (Object.keys(utm).length > 0) localStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(utm))
  } catch {
    // Приватний режим: без first-touch.
  }
}

export function getFirstTouchUtm(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(UTM_STORAGE_KEY) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

// --- Параметри ---
// Ніколи не передаємо: email, username, токени, паролі, аудіо, транскрипт.
const FORBIDDEN_PARAM = /email|user_?name|token|password|audio|transcript/i

function deviceParams(): EventProps {
  const ua = navigator.userAgent
  const browser = /edg\//i.test(ua) ? 'edge' : /firefox/i.test(ua) ? 'firefox' : /chrome|crios/i.test(ua) ? 'chrome' : /safari/i.test(ua) ? 'safari' : 'other'
  return {
    device_type: /mobi|android|iphone/i.test(ua) ? 'mobile' : 'desktop',
    browser,
    platform: 'web',
    app_version: (import.meta.env.VITE_APP_VERSION as string | undefined) ?? '0.0.0',
    ui_language: useUserStore.getState().interfaceLanguage,
  }
}

function sanitize(params: EventProps): EventProps {
  const out: EventProps = {}
  for (const [k, v] of Object.entries(params)) {
    if (FORBIDDEN_PARAM.test(k)) continue
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out[k] = typeof v === 'string' ? v.slice(0, 100) : v
  }
  return out
}

// Словник MarketingEventName бекенду: інші події він відхиляє (422), тож їх шлемо лише в GA4/PostHog.
const BACKEND_EVENT_NAMES: Record<string, string> = { video_start: 'first_video_start', sign_up: 'signup_completed' }
const BACKEND_EVENTS = new Set([
  'landing_view', 'first_video_start', 'mic_permission_requested', 'mic_permission_granted', 'mic_permission_denied',
  'first_phrase_repeated', 'phrase_result', 'videos_watched_5', 'silent_mode_used', 'session_end',
  'signup_completed', 'feedback_submitted', 'paywall_viewed', 'purchase_click', 'gap_reached',
])
const BACKEND_TOP_LEVEL = new Set(['device_type', 'browser', 'ui_language'])
const SESSION_KEY = 'mq-analytics-session'

function sessionId(): string {
  try {
    let id = sessionStorage.getItem(SESSION_KEY)
    if (!id) sessionStorage.setItem(SESSION_KEY, (id = crypto.randomUUID()))
    return id
  } catch {
    return (sessionIdFallback ??= crypto.randomUUID())
  }
}
let sessionIdFallback: string | undefined

const snakeCase = (k: string) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())

export function toBackendEvent(event: string, props: EventProps) {
  const top: EventProps = {}
  const properties: EventProps = {}
  for (const [k, v] of Object.entries(props)) (BACKEND_TOP_LEVEL.has(k) ? top : properties)[snakeCase(k)] = v
  const utm = getFirstTouchUtm()
  return {
    event_name: BACKEND_EVENT_NAMES[event] ?? event,
    visitor_id: useUserStore.getState().userId,
    session_id: sessionId(),
    client_event_id: crypto.randomUUID(),
    page_path: window.location.pathname,
    referrer_url: document.referrer || null,
    utm_source: utm.utm_source ?? null,
    utm_medium: utm.utm_medium ?? null,
    utm_campaign: utm.utm_campaign ?? null,
    utm_content: utm.utm_content ?? null,
    ...top,
    in_app_browser: /FBAN|FBAV|Instagram|Barcelona|Threads|musical_ly|TikTok|Line\/|; wv\)/i.test(navigator.userAgent),
    consent_granted: true, // викликається лише після перевірки згоди в trackEvent
    properties,
  }
}

// Продуктові події в бекенд (SQLAdmin), окремо від GA4. Відповідь: 204.
function sendToBackend(event: string, props: EventProps) {
  const body = toBackendEvent(event, props)
  if (!BACKEND_EVENTS.has(body.event_name)) return
  apiFetch('/marketing/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {})
}

export function trackEvent(event: string, params: EventProps = {}) {
  if (getAnalyticsConsent() !== true) return
  try {
    const props = sanitize({ ...deviceParams(), ...params })
    if (initialized) window.gtag?.('event', event, props)
    sendToBackend(event, props)
    if (POSTHOG_KEY) void getClient().then((posthog) => posthog?.capture(event, props))
  } catch {
    // Помилка аналітики не блокує основний потік.
  }
}

let lastPagePath: string | null = null

// Не дублює: той самий шлях підряд ігнорується. Перший page_view іде після згоди (initialized).
export function trackPageView(path: string) {
  if (!initialized || path === lastPagePath) return
  lastPagePath = path
  try {
    window.gtag?.('event', 'page_view', {
      page_path: path,
      page_location: window.location.origin + path,
      page_title: document.title,
    })
  } catch {
    // ignore
  }
}

function capture(event: string, properties: EventProps = {}) {
  trackEvent(event, { userLevel: useUserStore.getState().level, ...properties })
}

export function trackFirstPhraseRepeated(lessonId: string, attempts: number, correct: boolean) {
  const KEY = 'mq-first-phrase-sent'
  try {
    if (localStorage.getItem(KEY)) return
    localStorage.setItem(KEY, '1')
  } catch {
    return
  }
  trackEvent('first_phrase_repeated', { lesson_id: lessonId, attempts, correct })
}

export const trackMicPermission = (granted: boolean) => trackEvent(granted ? 'mic_permission_granted' : 'mic_permission_denied')
export const trackSignUp = () => trackEvent('sign_up')
export const trackPaywallViewed = (plan?: string) => trackEvent('paywall_viewed', plan ? { plan } : {})
export const trackPurchaseClick = (plan: string, value?: number, currency?: string) =>
  trackEvent('purchase_click', { plan, ...(value !== undefined && { value }), ...(currency && { currency }) })

export function trackLessonStarted(lessonId: string) {
  trackEvent('video_start', { lesson_id: lessonId })
}

export function trackGapReached(lessonId: string, gapId: string) {
  capture('gap_reached', { lessonId, gapId })
}

export function trackAnswerChecked(lessonId: string, gapId: string, verdict: Verdict, input: 'voice' | 'text', attempt: number) {
  capture('answer_checked', { lessonId, gapId, verdict, input, attempt })
}

export function trackHintShown(lessonId: string, gapId: string) {
  capture('hint_shown', { lessonId, gapId })
}

export function trackGapResolved(lessonId: string, gapId: string, resolution: 'correct' | 'revealed' | 'skipped' | 'passed', attempts: number) {
  capture('gap_resolved', { lessonId, gapId, resolution, attempts })
  if (resolution !== 'passed') {
    trackEvent('phrase_result', { lesson_id: lessonId, attempts, correct: resolution === 'correct' })
    if (resolution === 'correct') trackFirstPhraseRepeated(lessonId, attempts, true)
  }
}

export function trackMicDenied(lessonId: string, gapId: string) {
  capture('mic_denied', { lessonId, gapId })
}

export function trackReviewShown(lessonId: string, gapId: string) {
  capture('review_shown', { lessonId, gapId })
}

export function trackReviewAnswered(result: 'correct' | 'wrong' | 'skipped', lessonId: string, gapId: string) {
  capture('review_answered', { result, lessonId, gapId })
}

export function trackSpeakModeChosen(mode: 'tap' | 'hold', source: 'dialog' | 'profile') {
  capture('speak_mode_chosen', { mode, source })
}

export function trackLessonCompleted(lessonId: string, outcome: Outcome, correct: number, total: number) {
  capture('lesson_completed', { lessonId, outcome, correct, total })
}

export function trackLessonLiked(lessonId: string, liked: boolean) {
  capture('lesson_liked', { lessonId, liked })
}

export function trackLessonSaved(lessonId: string, saved: boolean) {
  capture('lesson_saved', { lessonId, saved })
}

export function trackCommentsOpened(lessonId: string) {
  capture('comments_opened', { lessonId })
}

export function trackCommentPosted(lessonId: string) {
  capture('comment_posted', { lessonId })
}

export function trackLessonShared(lessonId: string, method: 'native' | 'copy') {
  trackEvent('share', { lesson_id: lessonId, method })
}
