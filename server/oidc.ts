import crypto from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose'
import {
  SESSION_COOKIE,
  createOidcSession,
  destroySessionReturningIdToken,
  findOrLinkOidcUser,
  parseCookies,
  revokeOidcSessions,
  sessionCookiePath,
} from './auth'

type Disco = {
  issuer: string
  authorization_endpoint: string
  token_endpoint: string
  end_session_endpoint: string
  jwks_uri: string
}

type FlowCookie = {
  state: string
  nonce: string
  verifier: string
  next: string
}

const FLOW_COOKIE = 'sx_monitoring_oidc_flow'
const ID_TOKEN_COOKIE = 'sx_monitoring_id_token'

let discoCache: { at: number; value: Disco } | null = null
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null

function truthy(v: string | undefined) {
  return v === '1' || v === 'true' || v === 'yes' || v === 'on'
}

export function oidcEnabled() {
  return (
    truthy(process.env.OIDC_ENABLED) &&
    !!process.env.OIDC_CLIENT_ID &&
    !!process.env.OIDC_CLIENT_SECRET &&
    !!process.env.OIDC_ISSUER
  )
}

function issuer() {
  return (process.env.OIDC_ISSUER || '').replace(/\/+$/, '')
}

function clientId() {
  return process.env.OIDC_CLIENT_ID || ''
}

function clientSecret() {
  return process.env.OIDC_CLIENT_SECRET || ''
}

function publicOrigin() {
  return (process.env.PUBLIC_APP_ORIGIN || '').replace(/\/+$/, '')
}

function appBase() {
  return (process.env.MONITORING_BASE || '/monitoring').replace(/\/+$/, '') || ''
}

function redirectUri() {
  if (process.env.OIDC_REDIRECT_URI) return process.env.OIDC_REDIRECT_URI
  return `${publicOrigin()}${appBase()}/api/auth/oidc/callback`
}

function postLogoutRedirectUri() {
  if (process.env.OIDC_POST_LOGOUT_REDIRECT_URI) {
    return process.env.OIDC_POST_LOGOUT_REDIRECT_URI
  }
  return `${publicOrigin()}${appBase()}/`
}

function sessionSecret() {
  const s = process.env.SESSION_SECRET || ''
  if (s.length >= 32) return s
  // Dev fallback only — prod must set SESSION_SECRET
  return 'didban-dev-session-secret-change-me-32b'
}

function cookieSecure() {
  if (process.env.OIDC_COOKIE_SECURE != null) {
    return truthy(process.env.OIDC_COOKIE_SECURE)
  }
  return publicOrigin().startsWith('https://')
}

function flowCookiePath() {
  return `${appBase()}/api/auth/oidc` || '/api/auth/oidc'
}

function b64url(buf: Buffer) {
  return buf.toString('base64url')
}

function safeNext(p: string | null | undefined) {
  if (typeof p !== 'string') return '/'
  if (!p.startsWith('/') || p.startsWith('//')) return '/'
  return p
}

function signValue(payload: object) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = crypto
    .createHmac('sha256', sessionSecret())
    .update(body)
    .digest('base64url')
  return `${body}.${sig}`
}

function verifySigned<T>(raw: string | undefined): T | null {
  if (!raw) return null
  const i = raw.lastIndexOf('.')
  if (i < 0) return null
  const body = raw.slice(0, i)
  const sig = raw.slice(i + 1)
  const expect = crypto
    .createHmac('sha256', sessionSecret())
    .update(body)
    .digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expect)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T
  } catch {
    return null
  }
}

async function getDisco(): Promise<Disco> {
  const now = Date.now()
  if (discoCache && now - discoCache.at < 60 * 60 * 1000) return discoCache.value
  const res = await fetch(`${issuer()}/.well-known/openid-configuration`)
  if (!res.ok) throw new Error('OIDC discovery failed')
  const value = (await res.json()) as Disco
  discoCache = { at: now, value }
  jwks = createRemoteJWKSet(new URL(value.jwks_uri))
  return value
}

function getJwks() {
  if (!jwks) throw new Error('JWKS not ready')
  return jwks
}

function setCookie(
  name: string,
  value: string,
  opts: { path: string; maxAge: number; httpOnly?: boolean },
) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${opts.path}`,
    `Max-Age=${opts.maxAge}`,
    'SameSite=Lax',
  ]
  if (opts.httpOnly !== false) parts.push('HttpOnly')
  if (cookieSecure()) parts.push('Secure')
  return parts.join('; ')
}

function clearCookie(name: string, path: string) {
  const parts = [
    `${name}=`,
    `Path=${path}`,
    'Max-Age=0',
    'SameSite=Lax',
    'HttpOnly',
  ]
  if (cookieSecure()) parts.push('Secure')
  return parts.join('; ')
}

export function sessionSetCookie(token: string | null) {
  const path = sessionCookiePath()
  if (!token) return clearCookie(SESSION_COOKIE, path)
  const maxAge = 14 * 24 * 60 * 60
  return setCookie(SESSION_COOKIE, token, { path, maxAge })
}

function appendSetCookies(res: ServerResponse, cookies: string[]) {
  const prev = res.getHeader('Set-Cookie')
  const list = Array.isArray(prev)
    ? prev.map(String)
    : prev
      ? [String(prev)]
      : []
  res.setHeader('Set-Cookie', [...list, ...cookies])
}

function redirect(res: ServerResponse, location: string, cookies?: string[]) {
  res.statusCode = 302
  res.setHeader('Location', location)
  if (cookies?.length) appendSetCookies(res, cookies)
  res.end()
}

function htmlPage(res: ServerResponse, status: number, title: string, body: string) {
  res.statusCode = status
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>${title}</title>
<style>body{font-family:Tahoma,sans-serif;background:#f4f4f0;display:grid;place-items:center;min-height:100vh;margin:0}
.card{background:#fff;border:1px solid #ddd;border-radius:12px;padding:24px;max-width:420px;text-align:center}
a{color:#3d4a1f}</style></head><body><div class="card"><h1>${title}</h1><p>${body}</p>
<p><a href="${appBase()}/login?local=1">ورود اضطراری</a></p></div></body></html>`)
}

export async function handleOidcApi(
  req: IncomingMessage,
  res: ServerResponse,
  pathOnly: string,
): Promise<boolean> {
  if (!pathOnly.startsWith('/api/auth/oidc')) return false

  if (req.method === 'GET' && pathOnly === '/api/auth/oidc/status') {
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(
      JSON.stringify({
        enabled: oidcEnabled(),
        loginPath: `${appBase()}/api/auth/oidc/login`,
        localLoginParam: 'local=1',
      }),
    )
    return true
  }

  // Back-channel must work even when OIDC_ENABLED flipped off mid-session
  if (
    req.method === 'POST' &&
    pathOnly === '/api/auth/oidc/backchannel-logout'
  ) {
    await handleBackchannel(req, res)
    return true
  }

  if (!oidcEnabled()) {
    if (pathOnly === '/api/auth/oidc/login') {
      redirect(res, `${appBase()}/login?local=1`)
      return true
    }
    res.statusCode = 404
    res.end('OIDC disabled')
    return true
  }

  if (req.method === 'GET' && pathOnly === '/api/auth/oidc/login') {
    await handleLogin(req, res)
    return true
  }

  if (req.method === 'GET' && pathOnly === '/api/auth/oidc/callback') {
    await handleCallback(req, res)
    return true
  }

  if (
    (req.method === 'GET' || req.method === 'POST') &&
    pathOnly === '/api/auth/oidc/logout'
  ) {
    await handleLogout(req, res)
    return true
  }

  res.statusCode = 404
  res.end('not found')
  return true
}

async function handleLogin(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '/', 'http://localhost')
  const disco = await getDisco()
  const state = b64url(crypto.randomBytes(32))
  const nonce = b64url(crypto.randomBytes(32))
  const verifier = b64url(crypto.randomBytes(32))
  const challenge = b64url(
    crypto.createHash('sha256').update(verifier).digest(),
  )
  const flow: FlowCookie = {
    state,
    nonce,
    verifier,
    next: safeNext(url.searchParams.get('next')),
  }
  const auth = new URL(disco.authorization_endpoint)
  auth.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId(),
    redirect_uri: redirectUri(),
    scope: process.env.OIDC_SCOPES || 'openid',
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString()

  redirect(res, auth.toString(), [
    setCookie(FLOW_COOKIE, signValue(flow), {
      path: flowCookiePath(),
      maxAge: 600,
    }),
  ])
}

async function handleCallback(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '/', 'http://localhost')
  const cookies = parseCookies(req.headers.cookie)
  const flow = verifySigned<FlowCookie>(cookies[FLOW_COOKIE])
  const clearFlow = clearCookie(FLOW_COOKIE, flowCookiePath())

  if (!flow || url.searchParams.get('state') !== flow.state) {
    appendSetCookies(res, [clearFlow])
    htmlPage(res, 400, 'ورود نامعتبر', 'state نامعتبر است. دوباره تلاش کنید.')
    return
  }

  const err = url.searchParams.get('error')
  if (err) {
    appendSetCookies(res, [clearFlow])
    htmlPage(
      res,
      401,
      'ورود انجام نشد',
      url.searchParams.get('error_description') || err,
    )
    return
  }

  const code = url.searchParams.get('code')
  if (!code) {
    appendSetCookies(res, [clearFlow])
    htmlPage(res, 400, 'ورود ناقص', 'code برنگشت.')
    return
  }

  try {
    const disco = await getDisco()
    const tokenRes = await fetch(disco.token_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri(),
        code_verifier: flow.verifier,
        client_id: clientId(),
        client_secret: clientSecret(),
      }),
    })
    if (!tokenRes.ok) {
      appendSetCookies(res, [clearFlow])
      htmlPage(res, 401, 'تبادل توکن ناموفق', 'لطفاً دوباره وارد شوید.')
      return
    }
    const tokenJson = (await tokenRes.json()) as { id_token?: string }
    const idToken = tokenJson.id_token
    if (!idToken) {
      appendSetCookies(res, [clearFlow])
      htmlPage(res, 401, 'توکن خالی', 'id_token نیامد.')
      return
    }

    const { payload } = await jwtVerify(idToken, getJwks(), {
      issuer: issuer(),
      audience: clientId(),
      algorithms: ['RS256', 'PS256', 'ES256'],
      clockTolerance: 30,
      requiredClaims: ['exp', 'iat', 'sub', 'nonce'],
    })
    if (payload.nonce !== flow.nonce) {
      appendSetCookies(res, [clearFlow])
      htmlPage(res, 401, 'nonce نامعتبر', 'نشست امنیتی رد شد.')
      return
    }
    if (payload.azp && payload.azp !== clientId()) {
      appendSetCookies(res, [clearFlow])
      htmlPage(res, 401, 'کلاینت نامعتبر', 'azp مطابقت ندارد.')
      return
    }

    const linked = findOrLinkOidcUser({
      sub: String(payload.sub),
      sid: typeof payload.sid === 'string' ? payload.sid : undefined,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      email_verified: payload.email_verified === true,
      preferred_username:
        typeof payload.preferred_username === 'string'
          ? payload.preferred_username
          : undefined,
      name: typeof payload.name === 'string' ? payload.name : undefined,
      given_name:
        typeof payload.given_name === 'string' ? payload.given_name : undefined,
      family_name:
        typeof payload.family_name === 'string'
          ? payload.family_name
          : undefined,
      smx_guid:
        typeof (payload as JWTPayload & { smx_guid?: string }).smx_guid ===
        'string'
          ? (payload as JWTPayload & { smx_guid?: string }).smx_guid
          : undefined,
    })

    if ('error' in linked) {
      appendSetCookies(res, [clearFlow])
      htmlPage(res, linked.status, 'دسترسی ندارید', linked.error)
      return
    }

    const sessionToken = createOidcSession(linked.user.id, {
      sid: typeof payload.sid === 'string' ? payload.sid : undefined,
      idToken: idToken.length <= 3800 ? idToken : undefined,
    })

    const nextCookies = [clearFlow, sessionSetCookie(sessionToken)]
    if (idToken.length <= 3800) {
      nextCookies.push(
        setCookie(ID_TOKEN_COOKIE, idToken, {
          path: appBase() || '/',
          maxAge: 14 * 24 * 60 * 60,
        }),
      )
    }

    const nextPath = safeNext(flow.next)
    const dest = `${appBase()}${nextPath === '/' ? '/' : nextPath}`
    redirect(res, dest, nextCookies)
  } catch (e) {
    appendSetCookies(res, [clearFlow])
    const msg = e instanceof Error ? e.message : 'خطای SSO'
    htmlPage(res, 401, 'ورود SSO ناموفق', msg)
  }
}

async function handleLogout(req: IncomingMessage, res: ServerResponse) {
  const cookies = parseCookies(req.headers.cookie)
  const token = cookies[SESSION_COOKIE] || null
  let idToken = destroySessionReturningIdToken(token)
  if (!idToken) idToken = cookies[ID_TOKEN_COOKIE] || null

  const clears = [
    sessionSetCookie(null),
    clearCookie(ID_TOKEN_COOKIE, appBase() || '/'),
    clearCookie(FLOW_COOKIE, flowCookiePath()),
  ]

  try {
    const disco = await getDisco()
    const end = new URL(disco.end_session_endpoint)
    const params = new URLSearchParams({
      client_id: clientId(),
      post_logout_redirect_uri: postLogoutRedirectUri(),
    })
    if (idToken) params.set('id_token_hint', idToken)
    end.search = params.toString()
    redirect(res, end.toString(), clears)
  } catch {
    redirect(res, `${appBase()}/login?local=1`, clears)
  }
}

async function handleBackchannel(req: IncomingMessage, res: ServerResponse) {
  try {
    const raw = await readBody(req)
    const params = new URLSearchParams(raw)
    const logoutToken = params.get('logout_token')
    if (!logoutToken) {
      res.statusCode = 400
      res.end()
      return
    }
    await getDisco()
    const { payload } = await jwtVerify(logoutToken, getJwks(), {
      issuer: issuer(),
      audience: clientId(),
      clockTolerance: 30,
    })
    const events = payload.events as Record<string, unknown> | undefined
    const isLogout = !!events?.['http://schemas.openid.net/event/backchannel-logout']
    if (!isLogout || payload.nonce || !(payload.sub || payload.sid)) {
      res.statusCode = 400
      res.end()
      return
    }
    const result = revokeOidcSessions({
      sub: typeof payload.sub === 'string' ? payload.sub : undefined,
      sid: typeof payload.sid === 'string' ? payload.sid : undefined,
      jti: typeof payload.jti === 'string' ? payload.jti : undefined,
    })
    if (!result.ok && result.reason === 'replay') {
      res.statusCode = 400
      res.end()
      return
    }
    res.statusCode = 200
    res.end()
  } catch {
    res.statusCode = 400
    res.end()
  }
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  return Buffer.concat(chunks).toString('utf8')
}
