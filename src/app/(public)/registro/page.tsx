'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { Loader2, Eye, EyeOff } from 'lucide-react'
import Link from 'next/link'
import { PoliticaDatos } from '@/components/PoliticaDatos'

export default function RegistroPage() {
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [telefono, setTelefono] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  const handleRegistro = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            nombre_completo: nombre,
            telefono: telefono,
            rol: 'estudiante'
          }
        }
      })

      if (error) throw error

      toast.success('¡Cuenta creada!', { description: 'Ahora puedes iniciar sesión.' })
      setTimeout(() => { router.push('/login') }, 1500)
    } catch (error: any) {
      toast.error('Error al registrarse', { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-binary-pattern p-4 py-12">
      <Card className="w-full max-w-md border-0 shadow-2xl shadow-blue-900/10 bg-white">
        <CardHeader className="flex flex-col items-center pt-8">
          
          {/* Logo Oficial */}
          <img 
            src="/CiberHero.png" 
            alt="Logo CiberHéroe" 
            className="h-24 w-auto object-contain mb-4 drop-shadow-md"
          />
          
          <CardTitle className="text-3xl font-display font-bold text-gradient-primary">
            Únete a CiberHéroe
          </CardTitle>
          <CardDescription className="text-slate-500 font-medium text-center">
            Crea tu cuenta para comenzar tu entrenamiento.
          </CardDescription>
        </CardHeader>
        
        <form onSubmit={handleRegistro}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Nombre Completo</Label>
              <Input 
                value={nombre} 
                onChange={(e) => setNombre(e.target.value)} 
                placeholder="Ej: Jose Arbeloa" 
                className="h-12 bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)]" 
                required 
              />
            </div>
            
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Correo Electrónico</Label>
              <Input 
                type="text" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                placeholder="estudiante@alumnoeseit.edu.co" 
                className="h-12 bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)]" 
                required 
              />
            </div>
            
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Número de Teléfono</Label>
              <Input 
                type="tel" 
                value={telefono} 
                onChange={(e) => setTelefono(e.target.value)} 
                placeholder="Ej: 3001234567" 
                className="h-12 bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)]" 
                required 
              />
            </div>
            
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Contraseña</Label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="h-12 bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)] pr-10"
                  required
                  minLength={6}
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
            
            <div className="flex items-start space-x-3 pt-2">
              <input 
                type="checkbox" 
                required 
                className="mt-1 h-4 w-4 rounded border-slate-300 text-[var(--color-blue-royal)] focus:ring-[var(--color-blue-royal)]" 
              />
              <div className="text-sm text-slate-500 leading-relaxed">
                He leído y acepto la <PoliticaDatos /> y los términos del proyecto.
              </div>
            </div>
          </CardContent>
          
          <CardFooter className="flex flex-col gap-4 pb-8 pt-4">
            <Button 
              type="submit" 
              className="btn-primary w-full h-12 text-lg" 
              disabled={loading}
            >
              {loading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : 'Crear Cuenta'}
            </Button>
            
            <div className="relative w-full my-1">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-2 text-slate-400 font-semibold">o</span>
              </div>
            </div>

            <div className="text-center text-sm text-slate-600">
              ¿Ya tienes cuenta?{' '}
              <Link href="/login" className="text-[var(--color-purple-dark)] font-bold hover:text-[var(--color-orange-neon)] hover:underline transition-colors">
                Inicia sesión aquí
              </Link>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}