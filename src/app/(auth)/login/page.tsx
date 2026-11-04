'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { Shield, Loader2, Eye, EyeOff } from 'lucide-react'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const supabase = createClient()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    const { data: authData, error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      toast.error('Error al iniciar sesión', { description: error.message })
      setLoading(false)
      return
    }

    // Lee el rol directamente del Token (JWT), no de la base de datos
    const rol = authData.user.user_metadata?.rol || 'estudiante'
    
    toast.success('¡Bienvenido!')
    
    // Redirige
    window.location.href = rol === 'admin' ? '/admin' : '/test'
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
      <Card className="w-full max-w-md border-slate-700 bg-slate-800/50 backdrop-blur">
        <CardHeader className="flex flex-col items-center">
          <div className="h-16 w-16 rounded-full bg-emerald-500/10 flex items-center justify-center mb-4">
            <Shield className="h-8 w-8 text-emerald-400" />
          </div>
          <CardTitle className="text-2xl text-white">CiberHéroe</CardTitle>
          <CardDescription className="text-slate-400">Ingresa a tu cuenta</CardDescription>
        </CardHeader>
        <form onSubmit={handleLogin}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-slate-300">Correo Electrónico</Label>
              <Input type="text" value={email} onChange={(e) => setEmail(e.target.value)} required className="bg-slate-900/50 border-slate-700 text-white" />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-300">Contraseña</Label>
              <div className="relative">
                <Input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required className="bg-slate-900/50 border-slate-700 text-white pr-10" />
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 z-10 text-slate-400 hover:text-emerald-400" tabIndex={-1}>
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-3">
            <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : 'Iniciar Sesión'}
            </Button>
            <Link href="/recuperar-password" className="text-sm text-slate-400 hover:text-emerald-400 text-center">¿Olvidaste tu contraseña?</Link>
            <div className="text-center text-sm text-slate-400 mt-2">
              ¿No tienes cuenta? <Link href="/registro" className="text-emerald-400 font-semibold hover:underline">Regístrate aquí</Link>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}