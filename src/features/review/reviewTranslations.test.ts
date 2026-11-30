import { createInstance } from 'i18next'
import { expect, it } from 'vitest'
import en from '../../i18n/locales/en.json'
import es from '../../i18n/locales/es.json'
import uk from '../../i18n/locales/uk.json'

it('preserves review translations and resolves every scheduled plural form', async () => {
  const resources = { en: { translation: en }, uk: { translation: uk }, es: { translation: es } }
  const i18n = createInstance()
  await i18n.init({ resources, fallbackLng: 'en', interpolation: { escapeValue: false } })
  for (const [lng, { translation }] of Object.entries(resources)) {
    expect(translation.review.correct).toBe('¡Muy bien!')
    for (const value of Object.values(translation.review)) expect(value).not.toContain('?')
    expect(i18n.t('review.question', { lng, word: 'hello' })).toContain('«hello»')
    for (const days of [1, 3, 7, 21, 60]) {
      const line = i18n.t('review.nextReview', { lng, days, count: days })
      expect(line).toContain(String(days))
      expect(line).not.toContain('{{')
      expect(line).not.toBe('review.nextReview')
    }
  }
  expect(i18n.t('review.nextReview', { lng: 'uk', days: 3, count: 3 })).toContain('3 дні')
  expect(i18n.t('review.nextReview', { lng: 'uk', days: 7, count: 7 })).toContain('7 днів')
  expect(i18n.t('review.nextReview', { lng: 'uk', days: 21, count: 21 })).toContain('21 день')
})
