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
    redirect('/login')
  }

  // El rol se lee SOLO de la tabla perfiles. `user_metadata` no sirve para autorizar:
  // cualquier usuario puede modificarlo con supabase.auth.updateUser({ data: { rol: 'admin' } }).
  const { data: perfil } = await supabase
    .from('perfiles')
    .select('rol')
    .eq('id', user.id)
    .maybeSingle()

  if (perfil?.rol !== 'admin') {
    redirect('/test')
  }

  return <>{children}</>
}