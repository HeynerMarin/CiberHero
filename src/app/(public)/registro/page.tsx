'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { Shield, Loader2, Eye, EyeOff } from 'lucide-react'
import Link from 'next/link'
import { PoliticaDatos } from '@/components/PoliticaDatos' // <-- NUEVO IMPORT

const COHORTE_ID = '11111111-1111-1111-1111-111111111111'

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

    if (!email.endsWith('@eseit.edu.co') && !email.endsWith('@alumnoeseit.edu.co')) {
      toast.error('Debes usar tu correo institucional')
      return
    }

    setLoading(true)

    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
      })

      if (authError) throw authError

      const { data: codigo, error: rpcError } = await supabase.rpc('registrar_participante', {
        p_nombre: nombre,
        p_telefono: telefono,
        p_cohorte_id: COHORTE_ID
      })

      if (rpcError) throw rpcError

      toast.success(`¡Bienvenido CiberHéroe ${codigo}!`, {
        description: 'Tu cuenta ha sido creada exitosamente.'
      })

      setTimeout(() => {
        router.push('/login') 
      }, 2000)

    } catch (error: any) {
      console.error(error)
      toast.error('Error al registrarse', { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
      <Card className="w-full max-w-md border-slate-700 bg-slate-800/50 backdrop-blur">
        <CardHeader className="flex flex-col items-center">
          <div className="h-16 w-16 rounded-full bg-emerald-500/10 flex items-center justify-center mb-4">
            <Shield className="h-8 w-8 text-emerald-400" />
          </div>
          <CardTitle className="text-2xl text-white">Únete a CiberHéroe</CardTitle>
          <CardDescription className="text-slate-400 text-center">
            Crea tu cuenta para comenzar tu entrenamiento en ciberseguridad.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleRegistro}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-slate-300">Nombre Completo</Label>
              <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Jose Arbeloa" className="bg-slate-900/50 border-slate-700 text-white" required />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-300">Correo Institucional</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu.nombre@alumnoeseit.edu.co" className="bg-slate-900/50 border-slate-700 text-white" required />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-300">Número de WhatsApp</Label>
              <Input type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="Ej: 3001234567" className="bg-slate-900/50 border-slate-700 text-white" required />
            </div>
            
            <div className="space-y-2">
              <Label className="text-slate-300">Contraseña</Label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="bg-slate-900/50 border-slate-700 text-white pr-10"
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 text-slate-400 hover:text-emerald-400 transition-colors"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-start space-x-2 pt-2">
              <input type="checkbox" required className="mt-1" />
              <div className="text-xs text-slate-400 leading-tight">
                He leído y acepto la <PoliticaDatos /> y los términos del proyecto CiberHéroe.
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Crear Cuenta
            </Button>
            <Link href="/login" className="text-sm text-slate-400 hover:text-emerald-400 text-center">
              ¿Ya tienes cuenta? Inicia sesión aquí
            </Link>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}