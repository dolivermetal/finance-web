import { apiRequest } from '@/lib/api/client'

export type User = {
  id: string
  name: string
  login?: string
}

export type LoginRequest = {
  login: string
  password: string
}

export type TokenResponse = {
  accessToken: string
  tokenType: string
  expiresIn: number
}

export type PersonResponse = {
  id: number
  code: string
  name: string
  creationDate: string
}

export async function login(credentials: LoginRequest): Promise<TokenResponse> {
  return apiRequest<TokenResponse>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(credentials),
    },
    { skipAuthRefresh: true },
  )
}

export async function logout(): Promise<void> {
  await apiRequest<void>('/auth/logout', { method: 'POST' }, { skipAuthRefresh: true })
}

export async function getPerson(code: string): Promise<PersonResponse> {
  return apiRequest<PersonResponse>(`/persons/${encodeURIComponent(code)}`)
}
