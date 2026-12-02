'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { Loader2, Eye, EyeOff } from 'lucide-react' // Quité el Shield porque ya no se usa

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

    // Misma fuente de verdad que el layout del panel: la tabla perfiles, no user_metadata.
    const { data: perfil } = await supabase
      .from('perfiles')
      .select('rol')
      .eq('id', authData.user.id)
      .maybeSingle()
    toast.success('¡Bienvenido!')
    window.location.href = perfil?.rol === 'admin' ? '/admin' : '/inicio'
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-binary-pattern p-4">
      <Card className="w-full max-w-md border-0 shadow-2xl shadow-blue-900/10 bg-white">
        <CardHeader className="flex flex-col items-center pt-8">
          
          {/* AQUÍ ESTÁ TU LOGO */}
          <img 
            src="/CiberHero.png" 
            alt="Logo CiberHéroe" 
            className="h-24 w-auto object-contain mb-4 drop-shadow-md"
          />
          
          <CardTitle className="text-3xl font-display font-bold text-gradient-primary">
            CiberHéroe
          </CardTitle>
          <CardDescription className="text-slate-500 font-medium">
            Ingresa a tu cuenta
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleLogin}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Correo Electrónico</Label>
              <Input 
                type="text" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                required 
                className="h-12 bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)]" 
              />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Contraseña</Label>
              <div className="relative">
                <Input 
                  type={showPassword ? 'text' : 'password'} 
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)} 
                  required 
                  className="h-12 bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)] pr-10" 
                />
                <button 
                  type="button" 
                  onClick={() => setShowPassword((v) => !v)} 
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 text-slate-400 hover:text-[var(--color-blue-royal)]" 
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4 pb-8">
            <Button 
              type="submit" 
              className="btn-primary w-full h-12 text-lg" 
              disabled={loading}
            >
              {loading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : 'Iniciar Sesión'}
            </Button>
            
            <Link href="/recuperar-password" className="text-sm text-slate-500 hover:text-[var(--color-blue-royal)] font-medium">
              ¿Olvidaste tu contraseña?
            </Link>
            
            <div className="relative w-full my-1">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-slate-400 font-semibold">o</span>
              </div>
            </div>

            <div className="text-center text-sm text-slate-600">
              ¿No tienes cuenta?{' '}
              <Link href="/registro" className="text-[var(--color-purple-dark)] font-bold hover:text-[var(--color-orange-neon)] hover:underline transition-colors">
                Regístrate aquí
              </Link>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}