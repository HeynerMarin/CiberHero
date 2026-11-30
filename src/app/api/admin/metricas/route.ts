import { createHmac } from 'node:crypto'
import { esAdmin } from '@/lib/admin-servidor'
import { cargarMetricas } from '@/lib/metricas-servidor'

/** CSV para SPSS/R/Excel. Sin código de participante: el identificador es un HMAC no reversible. */
export async function GET() {
  if (!(await esAdmin())) return Response.json({ error: 'No autorizado' }, { status: 403 })

  try {
    const { casos, items, filas: datos } = (await cargarMetricas()).exportacion
    const seudonimo = (id: string) =>
      'P-' + createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(id).digest('hex').slice(0, 10)
    const celda = (v: string | number) => '"' + String(v).replaceAll('"', '""') + '"'
    const num = (v: number | null) => (v === null ? '' : String(Math.round(v * 100) / 100))

    // ruta: S = segura, P = parcial, I = insegura. Ítems: puntaje tal como está en la base, sin invertir.
    const columnas = [
      'id', 'etapa', 'casos_completados', 'recordatorios', 'pre_marcado',
      ...casos.flatMap((c) => [`ruta_caso${c.orden}_${c.tema}`, `pct_seguras_caso${c.orden}_${c.tema}`]),
      ...items,
    ].map(celda)
    const filas = datos.map((f) => [
      seudonimo(f.id), f.etapa, f.casos, f.recordatorios, f.preMarcado ? 1 : 0,
      ...casos.flatMap((_, k) => [f.rutas[k], num(f.seguras[k])]),
      ...f.items.map(num),
    ].map(celda).join(',')).sort() // ordenar por seudónimo: el orden original podría delatar a alguien

    return new Response(String.fromCharCode(0xfeff) + [columnas.join(','), ...filas].join('\r\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="ciberheroe_metricas.csv"',
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) {
    console.error('Error exportando métricas:', e)
    return Response.json({ error: 'No se pudo exportar' }, { status: 500 })
  }
}
