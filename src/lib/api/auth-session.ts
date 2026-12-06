import { performRequest } from './http'
import { ApiError } from './problem'

type RefreshTokenResponse = {
  accessToken: string
  tokenType: string
  expiresIn: number
}

type LockManagerLike = {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>
}

const REFRESH_LOCK = 'finance-auth-refresh'

let accessToken: string | null = null
let expiresAt = 0
let refreshPromise: Promise<string | null> | null = null
let sessionExpiredHandler: (() => void) | null = null

export function setAccessToken(token: string, expiresIn: number): void {
  accessToken = token
  expiresAt = Number.isFinite(expiresIn) && expiresIn > 0 ? Date.now() + expiresIn * 1000 : 0
}

export function clearAccessToken(): void {
  accessToken = null
  expiresAt = 0
}

export function getAccessToken(): string | null {
  if (!accessToken) {
    return null
  }

  if (expiresAt > 0 && Date.now() >= expiresAt) {
    return null
  }

  return accessToken
}

export function getAccessTokenSubject(token: string | null = accessToken): string | null {
  if (!token) {
    return null
  }

  const payload = token.split('.')[1]

  if (!payload) {
    return null
  }

  try {
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
    const parsed = JSON.parse(atob(padded)) as { sub?: unknown }

    return typeof parsed.sub === 'string' && parsed.sub.length > 0 ? parsed.sub : null
  } catch {
    return null
  }
}

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler
}

export function expireSession(): void {
  clearAccessToken()
  sessionExpiredHandler?.()
}

function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator === 'undefined') {
    return task()
  }

  const locks = (navigator as Navigator & { locks?: LockManagerLike }).locks

  if (locks) {
    return locks.request<T>(REFRESH_LOCK, task)
  }

  return task()
}

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise
  }

  refreshPromise = withRefreshLock(async () => {
    try {
      const response = await performRequest<RefreshTokenResponse>('/auth/refresh', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      })

      setAccessToken(response.accessToken, response.expiresIn)

      return response.accessToken
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        clearAccessToken()

        return null
      }

      throw error
    } finally {
      refreshPromise = null
    }
  })

  return refreshPromise
}
