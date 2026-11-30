import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

// Next.js 16: el antiguo `middleware` ahora se llama `proxy` y debe vivir en `src/proxy.ts`
// (al mismo nivel que `app/`). Solo refresca la cookie de sesión de Supabase; la autorización
// real la hacen el layout del panel (servidor) y las políticas RLS de la base de datos.
export async function proxy(request: NextRequest) {
  return await updateSession(request)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
