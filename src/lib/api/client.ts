import { expireSession, getAccessToken, refreshAccessToken } from './auth-session'
import { performRequest } from './http'
import { ApiError } from './problem'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
const AUTH_PATHS = new Set(['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'])

export type ApiRequestOptions = {
  skipAuthRefresh?: boolean
}

function isAuthPath(path: string): boolean {
  return AUTH_PATHS.has(path.split('?')[0] ?? path)
}

function buildHeaders(init: RequestInit, path: string, token: string | null): Headers {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers = new Headers(init.headers)

  if (token && !isAuthPath(path)) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  if (!SAFE_METHODS.has(method)) {
    headers.set('X-Requested-With', 'XMLHttpRequest')
  }

  return headers
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  options: ApiRequestOptions = {},
): Promise<T> {
  const tokenBeforeRequest = getAccessToken()

  try {
    return await performRequest<T>(path, {
      ...init,
      headers: buildHeaders(init, path, tokenBeforeRequest),
    })
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.status !== 401 ||
      options.skipAuthRefresh ||
      isAuthPath(path)
    ) {
      throw error
    }

    const currentToken = getAccessToken()

    if (currentToken && currentToken !== tokenBeforeRequest) {
      return performRequest<T>(path, {
        ...init,
        headers: buildHeaders(init, path, currentToken),
      })
    }

    let refreshedToken: string | null

    try {
      refreshedToken = await refreshAccessToken()
    } catch {
      expireSession()
      throw error
    }

    if (!refreshedToken) {
      expireSession()
      throw error
    }

    return performRequest<T>(path, {
      ...init,
      headers: buildHeaders(init, path, refreshedToken),
    })
  }
}
