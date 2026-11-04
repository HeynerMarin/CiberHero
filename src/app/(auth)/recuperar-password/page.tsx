'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { Shield, Loader2, ArrowLeft } from 'lucide-react'

export default function RecuperarPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const supabase = createClient()

  const handleRecuperar = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      // Esta es la URL a la que el usuario llegará después de hacer clic en el correo
      redirectTo: `${window.location.origin}/actualizar-password`,
    })

    if (error) {
      toast.error('Error', { description: error.message })
    } else {
      setEnviado(true)
      toast.success('Correo enviado', { description: 'Revisa tu bandeja de entrada.' })
    }
    setLoading(false)
  }

  if (enviado) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
        <Card className="w-full max-w-md border-slate-700 bg-slate-800/50 text-center py-8">
          <CardHeader>
            <div className="mx-auto h-16 w-16 rounded-full bg-emerald-500/10 flex items-center justify-center mb-4">
              <Shield className="h-8 w-8 text-emerald-400" />
            </div>
            <CardTitle className="text-2xl text-white">Revisa tu correo</CardTitle>
            <CardDescription className="text-slate-400 mt-2">
              Te hemos enviado un enlace a <strong>{email}</strong> para restablecer tu contraseña.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex justify-center">
            <Link href="/login">
              <Button variant="outline" className="border-slate-600 text-slate-300">
                <ArrowLeft className="mr-2 h-4 w-4" /> Volver al Login
              </Button>
            </Link>
          </CardFooter>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
      <Card className="w-full max-w-md border-slate-700 bg-slate-800/50 backdrop-blur">
        <CardHeader className="flex flex-col items-center">
          <CardTitle className="text-2xl text-white">Recuperar Contraseña</CardTitle>
          <CardDescription className="text-slate-400 text-center">
            Ingresa tu correo y te enviaremos un enlace para restablecerla.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleRecuperar}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-slate-300">Correo Electrónico</Label>
              <Input 
                type="email" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                placeholder="tu.nombre@eseit.edu.co" 
                className="bg-slate-900/50 border-slate-700 text-white" 
                required 
              />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Enviar Enlace
            </Button>
            <Link href="/login" className="text-sm text-slate-400 hover:text-emerald-400 text-center">
              Volver al inicio de sesión
            </Link>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}