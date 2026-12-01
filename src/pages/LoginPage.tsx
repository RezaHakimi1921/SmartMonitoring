import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router-dom'
import {
  Box,
  Button,
  Card,
  Stack,
  TextField,
  Typography,
} from '@smartx/design-system'
import { canAutoOidcRedirect, useAuth } from '../lib/authContext'

export function LoginPage() {
  const { user, loading, login, oidcEnabled, startOidcLogin } = useAuth()
  const location = useLocation()
  const [params] = useSearchParams()
  const localBreakGlass = params.get('local') === '1'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const from = (location.state as { from?: string } | null)?.from || '/'

  useEffect(() => {
    document.documentElement.dir = 'rtl'
    document.body.dir = 'rtl'
  }, [])

  useEffect(() => {
    if (loading || user) return
    if (!oidcEnabled || localBreakGlass) return
    if (!canAutoOidcRedirect()) return
    startOidcLogin(from)
  }, [loading, user, oidcEnabled, localBreakGlass, from, startOidcLogin])

  if (!loading && user) {
    return <Navigate to={from} replace />
  }

  if (oidcEnabled && !localBreakGlass && !user) {
    return (
      <Box
        sx={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          bgcolor: 'grey.100',
          p: 2,
        }}
      >
        <Typography variant="bodyMedium" color="text.secondary">
          در حال انتقال به ورود سازمانی…
        </Typography>
      </Box>
    )
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(username.trim(), password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ورود ناموفق')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        bgcolor: 'grey.100',
        p: 2,
      }}
    >
      <Card
        elevation={3}
        sx={{ width: '100%', maxWidth: 420, p: 1 }}
        title="ورود به دیدبان"
        subtitle={
          oidcEnabled
            ? 'ورود اضطراری محلی (فقط پشتیبانی)'
            : 'صدای مشتری · کنترل کیفیت اسمارت'
        }
      >
        <Box component="form" onSubmit={onSubmit}>
          <Stack spacing={2.5}>
            {oidcEnabled ? (
              <Button
                type="button"
                buttonVariant="filled"
                buttonSize="standard"
                fullWidth
                onClick={() => startOidcLogin(from)}
              >
                ورود با حساب سازمانی
              </Button>
            ) : null}
            <TextField
              label="نام کاربری"
              variant="outlined"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              fullWidth
              inputProps={{ minLength: 3 }}
            />
            <TextField
              label="رمز عبور"
              type="password"
              variant="outlined"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              fullWidth
              inputProps={{ minLength: 6 }}
            />
            {error ? (
              <Typography variant="bodySmall" color="error">
                {error}
              </Typography>
            ) : null}
            <Button
              type="submit"
              buttonVariant={oidcEnabled ? 'outlined' : 'filled'}
              buttonSize="standard"
              fullWidth
              loading={busy || loading}
              disabled={busy || loading}
            >
              {busy ? 'در حال ورود…' : 'ورود محلی'}
            </Button>
          </Stack>
        </Box>
      </Card>
    </Box>
  )
}
