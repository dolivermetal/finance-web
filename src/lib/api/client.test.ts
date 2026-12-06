import { delay, HttpResponse, http } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { server } from '@/test/msw/server'
import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
  setSessionExpiredHandler,
} from './auth-session'
import { apiRequest } from './client'

function unauthorized() {
  return HttpResponse.json({ error: 'unauthorized' }, { status: 401 })
}

afterEach(() => {
  clearAccessToken()
  setSessionExpiredHandler(null)
})

describe('apiRequest', () => {
  it('sends JSON and the requested-with header for unsafe methods', async () => {
    let receivedHeaders: Headers | undefined
    let receivedBody: unknown

    server.use(
      http.post('*/api/v1/test', async ({ request }) => {
        receivedHeaders = request.headers
        receivedBody = await request.json()

        return HttpResponse.json({ ok: true })
      }),
    )

    await expect(
      apiRequest('/test', {
        method: 'POST',
        body: JSON.stringify({ name: 'example' }),
      }),
    ).resolves.toEqual({ ok: true })

    expect(receivedHeaders?.get('x-requested-with')).toBe('XMLHttpRequest')
    expect(receivedHeaders?.get('content-type')).toContain('application/json')
    expect(receivedHeaders?.get('authorization')).toBeNull()
    expect(receivedBody).toEqual({ name: 'example' })
  })

  it('does not send the requested-with header for safe methods', async () => {
    let receivedHeaders: Headers | undefined

    server.use(
      http.get('*/api/v1/test', ({ request }) => {
        receivedHeaders = request.headers

        return HttpResponse.json({ ok: true })
      }),
    )

    await apiRequest('/test')

    expect(receivedHeaders?.get('x-requested-with')).toBeNull()
  })

  it('sends the access token as a bearer token', async () => {
    let receivedHeaders: Headers | undefined
    setAccessToken('access-token', 900)

    server.use(
      http.get('*/api/v1/test', ({ request }) => {
        receivedHeaders = request.headers

        return HttpResponse.json({ ok: true })
      }),
    )

    await apiRequest('/test')

    expect(receivedHeaders?.get('authorization')).toBe('Bearer access-token')
  })

  it('refreshes an expired token and retries the request once', async () => {
    let refreshCalls = 0
    let requestCalls = 0
    setAccessToken('expired-token', 900)

    server.use(
      http.post('*/api/v1/auth/refresh', ({ request }) => {
        refreshCalls += 1
        expect(request.headers.get('x-requested-with')).toBe('XMLHttpRequest')

        return HttpResponse.json({
          accessToken: 'fresh-token',
          tokenType: 'Bearer',
          expiresIn: 900,
        })
      }),
      http.get('*/api/v1/test', ({ request }) => {
        requestCalls += 1

        return request.headers.get('authorization') === 'Bearer fresh-token'
          ? HttpResponse.json({ ok: true })
          : unauthorized()
      }),
    )

    await expect(apiRequest('/test')).resolves.toEqual({ ok: true })

    expect(refreshCalls).toBe(1)
    expect(requestCalls).toBe(2)
    expect(getAccessToken()).toBe('fresh-token')
  })

  it('does not refresh auth endpoints', async () => {
    let refreshCalls = 0

    server.use(
      http.post('*/api/v1/auth/login', () => unauthorized()),
      http.post('*/api/v1/auth/refresh', () => {
        refreshCalls += 1

        return unauthorized()
      }),
    )

    await expect(apiRequest('/auth/login', { method: 'POST' })).rejects.toMatchObject({
      status: 401,
    })
    expect(refreshCalls).toBe(0)
  })

  it('deduplicates concurrent refreshes', async () => {
    let refreshCalls = 0
    setAccessToken('expired-token', 900)

    server.use(
      http.post('*/api/v1/auth/refresh', async () => {
        refreshCalls += 1
        await delay(20)

        return HttpResponse.json({
          accessToken: 'fresh-token',
          tokenType: 'Bearer',
          expiresIn: 900,
        })
      }),
      http.get('*/api/v1/test', ({ request }) =>
        request.headers.get('authorization') === 'Bearer fresh-token'
          ? HttpResponse.json({ ok: true })
          : unauthorized(),
      ),
    )

    await expect(Promise.all([apiRequest('/test'), apiRequest('/test')])).resolves.toEqual([
      { ok: true },
      { ok: true },
    ])
    expect(refreshCalls).toBe(1)
  })

  it('expires the session when refresh fails', async () => {
    let expired = false
    setAccessToken('expired-token', 900)
    setSessionExpiredHandler(() => {
      expired = true
    })

    server.use(
      http.post('*/api/v1/auth/refresh', () => unauthorized()),
      http.get('*/api/v1/test', () => unauthorized()),
    )

    await expect(apiRequest('/test')).rejects.toMatchObject({ status: 401 })
    expect(expired).toBe(true)
    expect(getAccessToken()).toBeNull()
  })

  it('maps Problem Details responses to ApiError', async () => {
    server.use(
      http.get('*/api/v1/test', () =>
        HttpResponse.json(
          {
            title: 'Validation failed',
            status: 422,
            detail: 'Dados inválidos',
          },
          {
            status: 422,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )

    await expect(apiRequest('/test')).rejects.toMatchObject({
      name: 'ApiError',
      status: 422,
      message: 'Dados inválidos',
    })
  })
})
