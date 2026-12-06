import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import {
  clearAccessToken,
  getAccessTokenSubject,
  refreshAccessToken,
  setAccessToken,
  setSessionExpiredHandler,
} from '@/lib/api/auth-session'
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context'
import {
  getPerson,
  login as loginRequest,
  logout as logoutRequest,
  type LoginRequest,
  type PersonResponse,
  type User,
} from './api'

const AUTH_QUERY_KEY = ['auth', 'session'] as const

function toUser(person: PersonResponse, login?: string): User {
  return {
    id: person.code,
    name: person.name,
    ...(login ? { login } : {}),
  }
}

async function bootstrapSession(): Promise<User | null> {
  const token = await refreshAccessToken()

  if (!token) {
    return null
  }

  const subject = getAccessTokenSubject(token)

  if (!subject) {
    clearAccessToken()

    return null
  }

  const person = await getPerson(subject)

  return toUser(person)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()

  useEffect(() => {
    setSessionExpiredHandler(() => {
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== 'auth',
      })
      queryClient.setQueryData(AUTH_QUERY_KEY, null)
    })

    return () => setSessionExpiredHandler(null)
  }, [queryClient])

  const meQuery = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: bootstrapSession,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })
  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginRequest) => {
      const tokens = await loginRequest(credentials)
      setAccessToken(tokens.accessToken, tokens.expiresIn)

      const subject = getAccessTokenSubject(tokens.accessToken)

      if (!subject) {
        clearAccessToken()
        throw new Error('Access token inválido.')
      }

      try {
        const person = await getPerson(subject)

        return toUser(person, credentials.login)
      } catch (error) {
        clearAccessToken()
        throw error
      }
    },
    onSuccess: (user) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, user)
    },
  })
  const logoutMutation = useMutation({
    mutationFn: logoutRequest,
    onSettled: () => {
      clearAccessToken()
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== 'auth',
      })
      queryClient.setQueryData(AUTH_QUERY_KEY, null)
    },
  })
  const login = useCallback(
    (credentials: LoginRequest) => loginMutation.mutateAsync(credentials),
    [loginMutation],
  )
  const logout = useCallback(() => logoutMutation.mutateAsync(), [logoutMutation])
  const status: AuthStatus = meQuery.isPending
    ? 'loading'
    : meQuery.data
      ? 'authenticated'
      : 'anonymous'
  const value = useMemo<AuthContextValue>(
    () => ({
      user: meQuery.data ?? null,
      status,
      login,
      logout,
    }),
    [login, logout, meQuery.data, status],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
