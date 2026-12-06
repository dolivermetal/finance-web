import { HttpResponse, http } from 'msw'
import type { LoginRequest, PersonResponse, TokenResponse, User } from '@/features/auth/api'

export const demoUser: User = {
  id: '6f0f4f1e-6b0f-4f0f-9f0f-000000000001',
  name: 'Ana Silva',
  login: 'ana@example.com',
}

const demoPassword = 'secret'

type AuthHandlerOptions = {
  currentUser?: User | null
}

let sessionUser: User | null = null

export function resetAuthState(): void {
  sessionUser = null
}

function encodeBase64Url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function createMockAccessToken(subject: string): string {
  const header = encodeBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = encodeBase64Url(
    JSON.stringify({
      sub: subject,
      typ: 'access',
      exp: Math.floor(Date.now() / 1000) + 900,
    }),
  )

  return `${header}.${payload}.mock-signature`
}

function tokenResponse(user: User): TokenResponse {
  return {
    accessToken: createMockAccessToken(user.id),
    tokenType: 'Bearer',
    expiresIn: 900,
  }
}

export function personResponse(user: User): PersonResponse {
  return {
    id: 1,
    code: user.id,
    name: user.name,
    creationDate: '2026-12-05T00:00:00',
  }
}

function unauthorized() {
  return HttpResponse.json({ error: 'unauthorized' }, { status: 401 })
}

function hasRequestedWithHeader(request: Request): boolean {
  return request.headers.get('x-requested-with') === 'XMLHttpRequest'
}

export function createAuthHandlers({ currentUser = null }: AuthHandlerOptions = {}) {
  sessionUser = currentUser

  return [
    http.post('*/api/v1/auth/login', async ({ request }) => {
      const credentials = (await request.json()) as Partial<LoginRequest>

      if (credentials.login === demoUser.login && credentials.password === demoPassword) {
        sessionUser = currentUser ?? demoUser

        return HttpResponse.json(tokenResponse(sessionUser))
      }

      return unauthorized()
    }),
    http.post('*/api/v1/auth/refresh', ({ request }) => {
      if (!hasRequestedWithHeader(request)) {
        return new HttpResponse(null, { status: 403 })
      }

      if (!sessionUser) {
        return unauthorized()
      }

      return HttpResponse.json(tokenResponse(sessionUser))
    }),
    http.post('*/api/v1/auth/logout', ({ request }) => {
      if (!hasRequestedWithHeader(request)) {
        return new HttpResponse(null, { status: 403 })
      }

      sessionUser = null

      return new HttpResponse(null, { status: 204 })
    }),
    http.get('*/api/v1/persons/:code', ({ params }) => {
      if (!sessionUser || params.code !== sessionUser.id) {
        return unauthorized()
      }

      return HttpResponse.json(personResponse(sessionUser))
    }),
  ]
}

export const authHandlers = createAuthHandlers()
