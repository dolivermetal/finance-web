import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, Loader2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError } from '@/lib/api/problem'
import { APP_NAME } from '@/lib/app-config'
import { LoadingScreen } from '@/components/layout/loading-screen'
import { usePageTitle } from '@/lib/use-page-title'
import { useAuth } from './auth-context'

const loginSchema = z.object({
  login: z
    .string()
    .trim()
    .min(1, 'Informe seu login.')
    .max(150, 'O login deve ter no máximo 150 caracteres.'),
  password: z.string().min(1, 'Informe sua senha.'),
})

type LoginFormValues = z.infer<typeof loginSchema>

type LocationState = {
  from?: {
    pathname?: string
  }
}

function getLoginErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Login ou senha inválidos.'
    }

    if (error.status === 429) {
      return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'
    }

    if (error.status === 400) {
      return 'Dados inválidos. Revise o login e a senha.'
    }

    if (error.status === 403) {
      return 'Não foi possível validar a sessão. Recarregue a página e tente novamente.'
    }
  }

  return 'Não foi possível entrar. Verifique sua conexão e tente novamente.'
}

export function LoginPage() {
  const { login, status } = useAuth()
  usePageTitle('Entrar')
  const navigate = useNavigate()
  const location = useLocation()
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      login: '',
      password: '',
    },
  })
  const requestedPath = (location.state as LocationState | null)?.from?.pathname
  const from = requestedPath && requestedPath !== '/login' ? requestedPath : '/'

  if (status === 'loading') {
    return <LoadingScreen />
  }

  if (status === 'authenticated') {
    return <Navigate to={from} replace />
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)

    try {
      await login(values)
      navigate(from, { replace: true })
    } catch (error) {
      setFormError(getLoginErrorMessage(error))
    }
  })

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Wallet className="size-5" aria-hidden="true" />
          </span>
          <span className="text-lg font-semibold tracking-tight">{APP_NAME}</span>
        </div>

        <Card>
          <CardHeader>
            <h1 className="font-heading text-base leading-snug font-medium">Entrar</h1>
            <CardDescription>Acesse sua conta para gerenciar suas finanças.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={onSubmit} noValidate>
              {formError ? (
                <Alert variant="destructive">
                  <AlertTitle>Não foi possível entrar</AlertTitle>
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="login">E-mail ou login</Label>
                <Input
                  id="login"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoFocus
                  spellCheck={false}
                  aria-invalid={errors.login ? true : undefined}
                  aria-describedby={errors.login ? 'login-error' : undefined}
                  {...register('login')}
                />
                {errors.login ? (
                  <p id="login-error" className="text-sm text-destructive">
                    {errors.login.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="pr-10"
                    aria-invalid={errors.password ? true : undefined}
                    aria-describedby={errors.password ? 'password-error' : undefined}
                    {...register('password')}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="absolute top-0.5 right-0.5"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    onClick={() => setShowPassword((visible) => !visible)}
                  >
                    {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </div>
                {errors.password ? (
                  <p id="password-error" className="text-sm text-destructive">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="animate-spin" aria-hidden="true" />
                    Entrando...
                  </>
                ) : (
                  'Entrar'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
