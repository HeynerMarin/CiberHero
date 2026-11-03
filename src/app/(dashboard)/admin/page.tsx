'use client'

import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Shield, LogOut, FileQuestion, Gamepad2 } from 'lucide-react'

export default function AdminDashboard() {
  const router = useRouter()
  const supabase = createClient()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-slate-900 p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-3">
            <Shield className="h-8 w-8 text-emerald-400" />
            <h1 className="text-3xl font-bold text-white">Panel de Administración</h1>
          </div>
          <Button variant="outline" onClick={handleLogout} className="text-white border-slate-600">
            <LogOut className="mr-2 h-4 w-4" />
            Cerrar Sesión
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="bg-slate-800/50 border-slate-700 cursor-pointer hover:bg-slate-800 transition" onClick={() => router.push('/admin/preguntas')}>
            <CardHeader>
              <FileQuestion className="h-10 w-10 text-emerald-400 mb-2" />
              <CardTitle className="text-white">Gestión de Preguntas</CardTitle>
              <CardDescription className="text-slate-400">
                Crear, editar y gestionar las preguntas del Pre-test y Post-test
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="bg-slate-800/50 border-slate-700 cursor-pointer hover:bg-slate-800 transition" onClick={() => router.push('/admin/escenarios')}>
            <CardHeader>
              <Gamepad2 className="h-10 w-10 text-emerald-400 mb-2" />
              <CardTitle className="text-white">Gestión de Escenarios</CardTitle>
              <CardDescription className="text-slate-400">
                Diseñar los 4 casos del juego RPG narrativo
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>
    </div>
  )
}