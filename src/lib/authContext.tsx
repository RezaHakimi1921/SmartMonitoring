import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  fetchMe,
  fetchOidcStatus,
  login as apiLogin,
  logout as apiLogout,
  oidcLoginUrl,
  type AuthUser,
} from './authApi'
import { fetchConfig } from './configApi'
import { setCachedConfig } from './storage'

type AuthState = {
  user: AuthUser | null
  loading: boolean
  configReady: boolean
  oidcEnabled: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
  reloadConfig: () => Promise<void>
  startOidcLogin: (nextPath?: string) => void
}

const AuthContext = createContext<AuthState | null>(null)

const OIDC_LOOP_KEY = 'didban_oidc_redirect_at'
const OIDC_SKIP_KEY = 'didban_skip_oidc_once'

async function hydrateConfig() {
  try {
    const config = await fetchConfig()
    setCachedConfig(config)
  } catch {
    setCachedConfig(null)
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [configReady, setConfigReady] = useState(false)
  const [oidcEnabled, setOidcEnabled] = useState(false)

  const reloadConfig = useCallback(async () => {
    await hydrateConfig()
    setConfigReady(true)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const [{ user: me, oidcEnabled: fromMe }, status] = await Promise.all([
        fetchMe(),
        fetchOidcStatus().catch(() => ({
          enabled: false,
          loginPath: '',
          localLoginParam: 'local=1',
        })),
      ])
      const enabled = fromMe || status.enabled
      setOidcEnabled(enabled)
      setUser(me)
      if (me) await hydrateConfig()
      else setCachedConfig(null)
    } catch {
      setUser(null)
      setCachedConfig(null)
    } finally {
      setConfigReady(true)
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const login = useCallback(async (username: string, password: string) => {
    const next = await apiLogin(username, password)
    setUser(next)
    await hydrateConfig()
    setConfigReady(true)
  }, [])

  const startOidcLogin = useCallback((nextPath?: string) => {
    const normalized =
      nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')
        ? nextPath
        : '/'
    window.location.replace(oidcLoginUrl(normalized))
  }, [])

  const logout = useCallback(async () => {
    try {
      sessionStorage.setItem(OIDC_SKIP_KEY, '1')
    } catch {
      /* ignore */
    }
    if (oidcEnabled) {
      await apiLogout({ oidc: true })
      return
    }
    await apiLogout()
    setUser(null)
    setCachedConfig(null)
  }, [oidcEnabled])

  const value = useMemo(
    () => ({
      user,
      loading,
      configReady,
      oidcEnabled,
      login,
      logout,
      refresh,
      reloadConfig,
      startOidcLogin,
    }),
    [
      user,
      loading,
      configReady,
      oidcEnabled,
      login,
      logout,
      refresh,
      reloadConfig,
      startOidcLogin,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}

export function isStaff(role: AuthUser['role'] | undefined) {
  return role === 'admin' || role === 'superadmin'
}

export function roleLabel(role: AuthUser['role'] | undefined) {
  if (role === 'superadmin') return 'سوپر ادمین'
  if (role === 'admin') return 'ادمین'
  return 'کاربر'
}

/** Guard against SSO redirect loops (min 20s between redirects). */
export function canAutoOidcRedirect() {
  try {
    if (sessionStorage.getItem(OIDC_SKIP_KEY) === '1') {
      sessionStorage.removeItem(OIDC_SKIP_KEY)
      return false
    }
    const last = Number(sessionStorage.getItem(OIDC_LOOP_KEY) || '0')
    if (Date.now() - last < 20_000) return false
    sessionStorage.setItem(OIDC_LOOP_KEY, String(Date.now()))
    return true
  } catch {
    return true
  }
}
