import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    console.log('❌ LAYOUT: Sin usuario autenticado')
    redirect('/login')
  }

  const { data: perfil, error: perfilError } = await supabase
    .from('perfiles')
    .select('rol')
    .eq('id', user.id)
    .maybeSingle()

  if (perfilError) {
    console.error('❌ LAYOUT: Error leyendo perfil:', perfilError.message)
  }

  if (perfil?.rol !== 'admin') {
    console.log('❌ LAYOUT: Rol no es admin:', perfil?.rol)
    redirect('/login')
  }

  console.log('✅ LAYOUT: Acceso concedido a', user.email)
  return <>{children}</>
}