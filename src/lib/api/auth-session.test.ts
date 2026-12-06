import { describe, expect, it } from 'vitest'
import { getAccessTokenSubject } from './auth-session'

function encodeBase64Url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function tokenWithPayload(payload: unknown): string {
  return `header.${encodeBase64Url(JSON.stringify(payload))}.signature`
}

describe('getAccessTokenSubject', () => {
  it('reads the subject from the JWT payload', () => {
    expect(getAccessTokenSubject(tokenWithPayload({ sub: 'person-code' }))).toBe('person-code')
  })

  it('accepts base64url payloads with padding removed', () => {
    expect(
      getAccessTokenSubject(tokenWithPayload({ sub: 'person-code-with-a-longer-value' })),
    ).toBe('person-code-with-a-longer-value')
  })

  it('returns null for a malformed token', () => {
    expect(getAccessTokenSubject('invalid-token')).toBeNull()
    expect(getAccessTokenSubject('header.not-json.signature')).toBeNull()
  })

  it('returns null when the subject is missing', () => {
    expect(getAccessTokenSubject(tokenWithPayload({ typ: 'access' }))).toBeNull()
  })

  it('returns null without a token', () => {
    expect(getAccessTokenSubject(null)).toBeNull()
  })
})
