'use client'

import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { LogOut, FileQuestion, Gamepad2, Mail, BarChart3 } from 'lucide-react'

export default function AdminDashboard() {
  const router = useRouter()
  const supabase = createClient()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-binary-pattern p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-10 bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
          <div className="flex items-center gap-4">
            <img 
              src="/CiberHero.png" 
              alt="Logo CiberHéroe" 
              className="h-12 w-auto object-contain"
            />
            <div>
              <h1 className="text-2xl font-display font-bold text-[var(--color-blue-dark)]">
                Panel de Administración
              </h1>
              <p className="text-slate-500 text-sm">Gestiona el contenido de CiberHéroe</p>
            </div>
          </div>
          
          <Button 
            variant="outline" 
            onClick={handleLogout} 
            className="border-[var(--color-blue-royal)] text-[var(--color-blue-royal)] hover:bg-[var(--color-blue-soft)] rounded-full px-6 transition-all"
          >
            <LogOut className="mr-2 h-4 w-4" />
            Cerrar Sesión
          </Button>
        </div>

        {/* Grid de Opciones */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Card Preguntas */}
          <Card 
            className="bg-white border-0 shadow-xl shadow-blue-900/5 cursor-pointer hover:-translate-y-1 hover:shadow-2xl transition-all duration-300 rounded-2xl overflow-hidden group" 
            onClick={() => router.push('/admin/preguntas')}
          >
            <div className="h-2 w-full bg-[var(--color-blue-royal)] group-hover:bg-gradient-primary transition-colors"></div>
            <CardHeader className="pt-8 pb-8">
              <div className="h-16 w-16 rounded-2xl bg-[var(--color-blue-soft)] flex items-center justify-center mb-6">
                <FileQuestion className="h-8 w-8 text-[var(--color-blue-royal)]" />
              </div>
              <CardTitle className="text-2xl font-display font-bold text-slate-800">
                Gestión de Preguntas
              </CardTitle>
              <CardDescription className="text-slate-500 text-base mt-2">
                Crear, editar y gestionar las preguntas del Pre-test y Post-test.
              </CardDescription>
            </CardHeader>
          </Card>

          {/* Card Métricas */}
          <Card
            className="bg-white border-0 shadow-xl shadow-purple-900/5 cursor-pointer hover:-translate-y-1 hover:shadow-2xl transition-all duration-300 rounded-2xl overflow-hidden group"
            onClick={() => router.push('/admin/metricas')}
          >
            <div className="h-2 w-full bg-[var(--color-purple-dark)]"></div>
            <CardHeader className="pt-8 pb-8">
              <div className="h-16 w-16 rounded-2xl bg-purple-50 flex items-center justify-center mb-6">
                <BarChart3 className="h-8 w-8 text-[var(--color-purple-dark)]" />
              </div>
              <CardTitle className="text-2xl font-display font-bold text-slate-800">
                Progreso y Métricas
              </CardTitle>
              <CardDescription className="text-slate-500 text-base mt-2">
                Seguimiento de participantes e indicadores del estudio.
              </CardDescription>
            </CardHeader>
          </Card>

          {/* Card Recuperación */}
          <Card
            className="bg-white border-0 shadow-xl shadow-blue-900/5 cursor-pointer hover:-translate-y-1 hover:shadow-2xl transition-all duration-300 rounded-2xl overflow-hidden group"
            onClick={() => router.push('/admin/recuperacion')}
          >
            <div className="h-2 w-full bg-[var(--color-blue-royal)]"></div>
            <CardHeader className="pt-8 pb-8">
              <div className="h-16 w-16 rounded-2xl bg-[var(--color-blue-soft)] flex items-center justify-center mb-6">
                <Mail className="h-8 w-8 text-[var(--color-blue-royal)]" />
              </div>
              <CardTitle className="text-2xl font-display font-bold text-slate-800">
                Correos de Recuperación
              </CardTitle>
              <CardDescription className="text-slate-500 text-base mt-2">
                Enviar enlaces de contraseña a quienes necesitan volver a la web.
              </CardDescription>
            </CardHeader>
          </Card>

          {/* Card Escenarios */}
          <Card 
            className="bg-white border-0 shadow-xl shadow-purple-900/5 cursor-pointer hover:-translate-y-1 hover:shadow-2xl transition-all duration-300 rounded-2xl overflow-hidden group" 
            onClick={() => router.push('/admin/escenarios')}
          >
            <div className="h-2 w-full bg-[var(--color-purple-dark)] group-hover:bg-gradient-cta transition-colors"></div>
            <CardHeader className="pt-8 pb-8">
              <div className="h-16 w-16 rounded-2xl bg-purple-50 flex items-center justify-center mb-6">
                <Gamepad2 className="h-8 w-8 text-[var(--color-purple-dark)]" />
              </div>
              <CardTitle className="text-2xl font-display font-bold text-slate-800">
                Gestión de Escenarios
              </CardTitle>
              <CardDescription className="text-slate-500 text-base mt-2">
                Diseñar los 4 casos del juego RPG narrativo y sus árboles de decisión.
              </CardDescription>
            </CardHeader>
          </Card>

        </div>
      </div>
    </div>
  )
}