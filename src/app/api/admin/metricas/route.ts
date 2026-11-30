import { createHmac } from 'node:crypto'
import { esAdmin } from '@/lib/admin-servidor'
import { cargarMetricas } from '@/lib/metricas-servidor'

/** CSV para SPSS/R/Excel. Sin código de participante: el identificador es un HMAC no reversible. */
export async function GET() {
  if (!(await esAdmin())) return Response.json({ error: 'No autorizado' }, { status: 403 })

  try {
    const { exportacion, temas } = await cargarMetricas()
    const seudonimo = (id: string) =>
      'P-' + createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(id).digest('hex').slice(0, 10)
    const num = (v: number | null) => (v === null ? '' : v.toFixed(2))

    const columnas = [
      'id', 'etapa', 'casos_completados', 'recordatorios', 'pre_excluido', 'pre_total', 'post_total',
      ...temas.flatMap((t) => [`pre_${t}`, `post_${t}`]), 'juego_caso1', 'juego_caso2', 'juego_caso3',
    ]
    const filas = exportacion.map((f) => [
      seudonimo(f.id), f.etapa, f.casos, f.recordatorios, f.preExcluido ? 1 : 0, num(f.preTotal), num(f.postTotal),
      ...f.temas.flatMap((t) => [num(t.pre), num(t.post)]), ...[0, 1, 2].map((i) => num(f.juego[i] ?? null)),
    ].join(',')).sort() // ordenar por seudónimo: el orden original podría delatar a alguien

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
