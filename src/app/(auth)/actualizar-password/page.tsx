'use client'

import { useState, useEffect } from 'react'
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
  const [validando, setValidando] = useState(true)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        toast.error('Enlace inválido o expirado')
        router.push('/login')
      } else {
        setValidando(false)
      }
    }
    checkSession()
  }, [router, supabase])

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

  if (validando) {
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