import Link from 'next/link'
import { esAdmin } from '@/lib/admin-servidor'
import { cargarMetricas } from '@/lib/metricas-servidor'
import type { MetricasPanel } from '@/lib/metricas'
import PanelMetricas from './PanelMetricas'

export const dynamic = 'force-dynamic'

export default async function MetricasPage() {
  if (!(await esAdmin())) {
    return <Aviso texto="Tu cuenta no está autorizada. Añade tu UUID a ADMIN_USER_IDS en Netlify y vuelve a desplegar." />
  }

  let metricas: MetricasPanel
  try {
    const { exportacion: _, ...resto } = await cargarMetricas()
    void _
    metricas = resto
  } catch (e) {
    console.error('Error cargando métricas:', e)
    return <Aviso texto={e instanceof Error ? e.message : 'No se pudieron cargar las métricas.'} />
  }
  return <PanelMetricas m={metricas} generado={new Date().toISOString()} />
}

function Aviso({ texto }: { texto: string }) {
  return (
    <div className="min-h-screen bg-binary-pattern flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 max-w-lg text-slate-700 space-y-4">
        <p>{texto}</p>
        <Link href="/admin" className="text-[var(--color-blue-royal)] font-semibold underline">Volver al panel</Link>
      </div>
    </div>
  )
}
