import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./http', () => ({ apiFetch: vi.fn() }))
vi.mock('../store/useUserStore', () => ({ useUserStore: { getState: () => ({ userId: 'visitor-1' }) } }))

const memoryStorage = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
vi.stubGlobal('localStorage', memoryStorage())
vi.stubGlobal('sessionStorage', memoryStorage())
vi.stubGlobal('window', { location: { pathname: '/lesson/breaking-bad' } })
vi.stubGlobal('document', { referrer: '' })
vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 Chrome/120' })

const { toBackendEvent } = await import('./analytics')

describe('toBackendEvent', () => {
  beforeEach(() => {
    localStorage.setItem('mq-first-touch-utm', JSON.stringify({ utm_source: 'threads', utm_campaign: 'launch' }))
  })

  it('maps the internal payload to the backend contract', () => {
    const body = toBackendEvent('gap_reached', {
      device_type: 'desktop', browser: 'chrome', ui_language: 'en', platform: 'web', app_version: '1.2.3',
      userLevel: 'A2', lessonId: 'breaking-bad', gapId: 'ayuda',
    })
    expect(body).toMatchObject({
      event_name: 'gap_reached',
      visitor_id: 'visitor-1',
      page_path: '/lesson/breaking-bad',
      in_app_browser: false,
      utm_source: 'threads', utm_medium: null, utm_campaign: 'launch', utm_content: null,
      device_type: 'desktop', browser: 'chrome', ui_language: 'en',
      consent_granted: true,
      properties: { gap_id: 'ayuda', lesson_id: 'breaking-bad', user_level: 'A2', platform: 'web', app_version: '1.2.3' },
    })
    expect(body.session_id).toBe(toBackendEvent('x', {}).session_id)
    expect(body.client_event_id).not.toBe(toBackendEvent('x', {}).client_event_id)
  })

  it('renames events to the backend vocabulary', () => {
    expect(toBackendEvent('video_start', {}).event_name).toBe('first_video_start')
    expect(toBackendEvent('sign_up', {}).event_name).toBe('signup_completed')
  })
})
