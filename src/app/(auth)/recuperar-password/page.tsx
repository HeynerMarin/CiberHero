'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { Loader2, ArrowLeft } from 'lucide-react'

export default function RecuperarPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const supabase = createClient()

  const handleRecuperar = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/actualizar-password`,
    })

    if (error) {
      toast.error('No se pudo enviar el correo', {
        description: error.status === 429
          ? 'Se hicieron demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.'
          : error.message,
      })
    } else {
      setEnviado(true)
      toast.success('Correo enviado', { description: 'Revisa tu bandeja de entrada.' })
    }
    setLoading(false)
  }

  if (enviado) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-binary-pattern p-4">
        <Card className="w-full max-w-md border-0 shadow-2xl shadow-blue-900/10 bg-white text-center py-8">
          <CardHeader className="flex flex-col items-center">
            <img 
              src="/CiberHero.png" 
              alt="Logo CiberHéroe" 
              className="h-20 w-auto object-contain mb-4 drop-shadow-md"
            />
            <CardTitle className="text-2xl font-display font-bold text-gradient-primary">
              Revisa tu correo
            </CardTitle>
            <CardDescription className="text-slate-500 mt-2">
              Si <strong className="text-slate-700">{email}</strong> está registrado, recibirás un enlace para restablecer tu contraseña. Revisa también la carpeta de spam.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex justify-center pt-4">
            <Link href="/login">
              <Button variant="outline" className="border-[var(--color-blue-royal)] text-[var(--color-blue-royal)] hover:bg-[var(--color-blue-soft)] rounded-full px-6">
                <ArrowLeft className="mr-2 h-4 w-4" /> Volver al Login
              </Button>
            </Link>
          </CardFooter>
        </Card>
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
          
          <CardTitle className="text-2xl font-display font-bold text-gradient-primary">
            Recuperar Contraseña
          </CardTitle>
          <CardDescription className="text-slate-500 font-medium text-center">
            Ingresa tu correo y te enviaremos un enlace para restablecerla.
          </CardDescription>
        </CardHeader>
        
        <form onSubmit={handleRecuperar}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Correo Electrónico</Label>
              <Input 
                type="email" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                placeholder="tu.nombre@eseit.edu.co" 
                className="h-12 bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)]" 
                required 
              />
            </div>
          </CardContent>
          
          <CardFooter className="flex flex-col gap-4 pb-8 pt-4">
            <Button 
              type="submit" 
              className="btn-primary w-full h-12 text-lg" 
              disabled={loading}
            >
              {loading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : 'Enviar Enlace'}
            </Button>
            
            <Link href="/login" className="text-sm text-slate-500 hover:text-[var(--color-blue-royal)] font-medium transition-colors text-center mt-2">
              Volver al inicio de sesión
            </Link>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}