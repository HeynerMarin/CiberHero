'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { Loader2, Eye, EyeOff } from 'lucide-react'

export default function ActualizarPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [estado, setEstado] = useState<'validando' | 'listo' | 'invalido'>('validando')
  // Token pendiente de canjear. Se canjea al enviar el formulario (no al abrir la página)
  // para que los antivirus de correo que abren enlaces no lo consuman.
  const tokenHash = useRef<string | null>(null)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const validarEnlace = async () => {
      const params = new URLSearchParams(window.location.search)

      // Plantilla nueva: ?token_hash=...&type=recovery (funciona en cualquier dispositivo)
      const token = params.get('token_hash')
      if (token && params.get('type') === 'recovery') {
        tokenHash.current = token
        setEstado('listo')
        return
      }

      // Plantilla por defecto: ?code=... (solo en el navegador que pidió el correo).
      // Se exige que el canje haya ido bien: si falla, getSession() devolvería una sesión
      // anterior y se cambiaría la contraseña de otra cuenta.
      const traeCodigo = params.has('code')
      const { error } = await supabase.auth.initialize()
      const { data: { session } } = await supabase.auth.getSession()
      setEstado(traeCodigo && !error && session ? 'listo' : 'invalido')
    }
    validarEnlace()
  }, [supabase])

  const handleActualizar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== confirmPassword) {
      toast.error('Las contraseñas no coinciden')
      return
    }
    if (password.length < 6) {
      toast.error('La contraseña debe tener al menos 6 caracteres')
      return
    }

    setLoading(true)

    if (tokenHash.current) {
      const { error: errToken } = await supabase.auth.verifyOtp({
        token_hash: tokenHash.current,
        type: 'recovery',
      })
      if (errToken) {
        setLoading(false)
        // Un 4xx significa token usado o vencido; un fallo de red o un 429 permite reintentar.
        if (errToken.status && errToken.status >= 400 && errToken.status < 500 && errToken.status !== 429) {
          setEstado('invalido')
        } else {
          toast.error('No se pudo validar el enlace', { description: 'Inténtalo de nuevo en un momento.' })
        }
        return
      }
      tokenHash.current = null // ya hay sesión: si la contraseña se rechaza, se puede reintentar
      window.history.replaceState(null, '', '/actualizar-password')
    }

    const { error } = await supabase.auth.updateUser({ password })

    if (error) {
      toast.error('Error al actualizar', { description: error.message })
    } else {
      toast.success('¡Contraseña actualizada!', { description: 'Ya puedes iniciar sesión.' })
      await supabase.auth.signOut()
      router.push('/login')
    }
    setLoading(false)
  }

  if (estado === 'invalido') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-binary-pattern p-4">
        <Card className="w-full max-w-md border-0 shadow-2xl shadow-blue-900/10 bg-white text-center py-8">
          <CardHeader>
            <CardTitle className="text-2xl font-display font-bold text-gradient-primary">
              Este enlace ya no es válido
            </CardTitle>
            <CardDescription className="text-slate-500 mt-2">
              Venció, ya se usó o se abrió en otro navegador. Pide uno nuevo y abre el correo más reciente.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex justify-center pt-4">
            <Link href="/recuperar-password" className="btn-primary rounded-full px-6 py-3">
              Pedir un enlace nuevo
            </Link>
          </CardFooter>
        </Card>
      </div>
    )
  }

  if (estado === 'validando') {
    return (
      <div className="min-h-screen bg-binary-pattern flex items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-[var(--color-blue-royal)]" />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-binary-pattern p-4">
      <Card className="w-full max-w-md border-0 shadow-2xl shadow-blue-900/10 bg-white">
        <CardHeader className="flex flex-col items-center pt-8">
          
          <img 
            src="/CiberHero.png" 
            alt="Logo CiberHéroe" 
            className="h-24 w-auto object-contain mb-4 drop-shadow-md"
          />
          
          <CardTitle className="text-3xl font-display font-bold text-gradient-primary">
            Nueva Contraseña
          </CardTitle>
          <CardDescription className="text-slate-500 font-medium text-center">
            Ingresa tu nueva contraseña para CiberHéroe.
          </CardDescription>
        </CardHeader>
        
        <form onSubmit={handleActualizar}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Nueva Contraseña</Label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)] pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 text-slate-400 hover:text-[var(--color-blue-royal)] transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
            
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Confirmar Contraseña</Label>
              <Input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-12 bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)]"
                required
              />
            </div>
          </CardContent>
          
          <CardFooter className="pb-8 pt-4">
            <Button 
              type="submit" 
              className="btn-primary w-full h-12 text-lg" 
              disabled={loading}
            >
              {loading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : 'Actualizar Contraseña'}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}