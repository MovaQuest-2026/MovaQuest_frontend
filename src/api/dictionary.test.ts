import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./http', () => ({ apiFetch: vi.fn() }))

import { getDictionary, practiceWords } from './dictionary'
import { apiFetch } from './http'

const mocked = vi.mocked(apiFetch)
const empty = { items: [], total: 0, updatedAt: null }

describe('dictionary api', () => {
  beforeEach(() => {
    mocked.mockReset()
    mocked.mockResolvedValue(empty)
  })

  it('loads the dictionary from the account endpoint', async () => {
    await expect(getDictionary('a1')).resolves.toEqual(empty)
    expect(mocked).toHaveBeenCalledWith('/me/dictionary')
  })

  it('records a repetition with a JSON body', async () => {
    const items = [{ lessonId: 'hola', gapId: 'cafe' }]
    await practiceWords('a1', items, true)
    const [path, init] = mocked.mock.calls[0]
    expect(path).toBe('/me/dictionary/practice')
    expect(init).toMatchObject({ method: 'POST', keepalive: true })
    expect(JSON.parse(String(init?.body))).toEqual({ items })
  })
})
