'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Download, TriangleAlert } from 'lucide-react'
import type { Estado, MetricasPanel } from '@/lib/metricas'

// Pre = morado, Post = azul: par validado para daltonismo. El color sigue a la serie, nunca al valor.
const PRE = 'var(--color-purple-light)'
const POST = 'var(--color-blue-royal)'

const TEMAS: Record<string, string> = {
  phishing: 'Phishing', ing_social: 'Ingeniería social', credenciales: 'Credenciales', malware: 'Malware',
}
const NIVELES: Record<string, string> = {
  correcta: 'Correcta', parcial: 'Parcial', incorrecta: 'Incorrecta', desconocimiento: 'No lo sé',
}
const ESTADOS: Record<Estado, { texto: string; marca: string; clase: string }> = {
  termino: { texto: 'Terminó', marca: '✓', clase: 'bg-green-50 text-green-800 border-green-200' },
  'al-dia': { texto: 'Al día', marca: '●', clase: 'bg-blue-50 text-blue-800 border-blue-200' },
  detenido: { texto: 'Detenido 2–7 días', marca: '▲', clase: 'bg-amber-50 text-amber-900 border-amber-200' },
  inactivo: { texto: 'Inactivo +7 días', marca: '■', clase: 'bg-red-50 text-red-800 border-red-200' },
  'sin-fecha': { texto: 'Sin actividad', marca: '○', clase: 'bg-slate-50 text-slate-700 border-slate-200' },
}

const n1 = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
const n2 = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 2, minimumFractionDigits: 2 })
const signo = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + n1(Math.abs(v))
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)} %` : '—')
const tema = (t: string) => TEMAS[t] ?? t
const fecha = (ms: number | string) =>
  new Date(ms).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'medium', timeStyle: 'short' })
const duracion = (min: number) =>
  min < 60 ? `${Math.round(min)} min` : min < 1440 ? `${n1(min / 60)} h` : `${n1(min / 1440)} días`

export default function PanelMetricas({ m, generado }: { m: MetricasPanel; generado: string }) {
  const [vista, setVista] = useState<'metricas' | 'seguimiento'>('metricas')

  return (
    <div className="min-h-screen bg-binary-pattern p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <div>
            <Link href="/admin" className="inline-flex items-center text-sm text-slate-500 hover:text-[var(--color-blue-dark)]">
              <ArrowLeft className="mr-1 h-4 w-4" /> Volver al panel
            </Link>
            <h1 className="text-2xl font-display font-bold text-[var(--color-blue-dark)]">Progreso y métricas</h1>
            <p className="text-sm text-slate-500">Datos al {fecha(generado)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(['metricas', 'seguimiento'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setVista(v)}
                aria-pressed={vista === v}
                className={`px-4 h-10 rounded-full text-sm font-semibold border ${vista === v
                  ? 'bg-[var(--color-blue-dark)] text-white border-transparent'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
              >
                {v === 'metricas' ? 'Métricas' : 'Seguimiento'}
              </button>
            ))}
            <a
              href="/api/admin/metricas"
              download
              className="inline-flex items-center px-4 h-10 rounded-full text-sm font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <Download className="mr-2 h-4 w-4" /> CSV seudonimizado
            </a>
          </div>
        </header>

        {m.avisos.length > 0 && (
          <section className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-sm text-amber-950">
            <h2 className="font-bold flex items-center gap-2 mb-2"><TriangleAlert className="h-4 w-4" /> Antes de interpretar</h2>
            <ul className="list-disc pl-5 space-y-1">{m.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
          </section>
        )}

        {vista === 'metricas' ? <Metricas m={m} /> : <Seguimiento filas={m.seguimiento} />}
      </div>
    </div>
  )
}

// ───────────────────────── Métricas ─────────────────────────

function Metricas({ m }: { m: MetricasPanel }) {
  const e = m.efectividad
  const registrados = m.embudo[0].n
  const pre = m.embudo[1].n
  const post = m.embudo[m.embudo.length - 1].n

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Dato titulo="Cambio pre → post" valor={e ? `${signo(e.diferencia)} pts` : '—'}
          nota={e ? `IC 95 %: ${signo(e.icInf)} a ${signo(e.icSup)} · n = ${m.n}` : `n = ${m.n}; se necesitan 5`} />
        <Dato titulo="Finalización" valor={pct(post, pre)} nota={`${post} post-test de ${pre} pre-test`} />
        <Dato titulo="Participantes" valor={String(registrados)} nota="Sin administradores ni cuentas excluidas" />
        <Dato titulo="NPS" valor={m.nps ? signo(Math.round(m.nps.valor)).replace(',0', '') : '—'}
          nota={m.nps ? `n = ${m.nps.n} · escala de −100 a 100` : 'Sin suficientes respuestas 0–10'} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Tarjeta titulo="Cambio por tema" nota="Promedio de 0 a 100 de las mismas personas antes y después. Cada tema pesa igual en el total.">
          {m.porTema.length ? (
            <>
              <Leyenda items={[['Pre-test', PRE], ['Post-test', POST]]} />
              <div className="space-y-4">
                {m.porTema.map((t) => <Mancuerna key={t.tema} {...t} />)}
              </div>
              <p className="text-xs text-slate-500 mt-3">Por tema es exploratorio: son varias comparaciones con la misma muestra.</p>
            </>
          ) : <Insuficiente n={m.n} />}
        </Tarjeta>

        <Tarjeta titulo="¿Cuántas personas cambiaron?" nota="Que el promedio no esconda a quienes bajaron.">
          {e ? (
            <>
              <div className="grid grid-cols-3 gap-3 mb-5">
                {([['▲ Mejoran', e.mejoran], ['= Igual', e.igual], ['▼ Bajan', e.bajan]] as const).map(([t, v]) => (
                  <div key={t} className="rounded-xl bg-slate-50 p-3">
                    <div className="text-xs text-slate-600">{t}</div>
                    <div className="text-2xl font-bold text-slate-900">{v}</div>
                    <div className="text-xs text-slate-500">{pct(v, m.n)}</div>
                  </div>
                ))}
              </div>
              <dl className="text-sm divide-y divide-slate-100">
                <Linea t="Promedio pre → post" v={`${n1(e.pre)} → ${n1(e.post)}`} />
                <Linea t="Wilcoxon pareado (p)" v={e.wilcoxon ? (e.wilcoxon.p < 0.001 ? '< 0,001' : e.wilcoxon.p.toLocaleString('es-CO', { maximumFractionDigits: 3 })) : 'Sin cambios'} />
                <Linea t="Tamaño del efecto (r biserial)" v={e.wilcoxon ? n2(e.wilcoxon.r) : '—'} />
                <Linea t="Tamaño del efecto (d de Cohen pareada)" v={e.dz === null ? '—' : n2(e.dz)} />
                <Linea t="Ganancia normalizada" v={e.ganancia === null ? '—' : `${n2(e.ganancia)} (n = ${e.gananciaN})`} />
              </dl>
            </>
          ) : <Insuficiente n={m.n} />}
        </Tarjeta>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Tarjeta titulo="Embudo de participación" nota="Personas que alcanzaron cada etapa y porcentaje sobre el registro.">
          <div className="space-y-2">
            {m.embudo.map((x) => (
              <Barra key={x.etapa} etiqueta={x.etapa} ancho={registrados ? (100 * x.n) / registrados : 0}
                valor={`${x.n} · ${pct(x.n, registrados)}`} />
            ))}
          </div>
        </Tarjeta>

        <Tarjeta titulo="Dónde se detienen" nota="Casos en curso sin actividad por más de 2 días, según el paso.">
          {m.abandono.length ? (
            <div className="space-y-2">
              {m.abandono.map((x) => (
                <Barra key={x.id} etiqueta={`Caso ${x.caso} · paso ${x.paso}`}
                  ancho={(100 * x.n) / m.abandono[0].n} valor={String(x.n)} />
              ))}
            </div>
          ) : <p className="text-sm text-slate-500">Nadie está detenido a mitad de un caso.</p>}
        </Tarjeta>
      </div>

      <Tarjeta titulo="Tipo de respuesta por tema" nota="Pasar de «No lo sé» a «Correcta» es aprender; pasar a «Incorrecta» es cambiar el error.">
        {m.niveles.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b text-slate-600">
                  <th className="p-2">Tema</th>
                  {Object.values(NIVELES).map((t) => <th key={t} className="p-2 text-right">{t}<br /><span className="font-normal text-xs">pre → post</span></th>)}
                </tr>
              </thead>
              <tbody>
                {m.niveles.map((x) => (
                  <tr key={x.tema} className="border-b border-slate-100 text-slate-800">
                    <td className="p-2 font-medium">{tema(x.tema)}</td>
                    {x.pre.map((p, i) => (
                      <td key={p.nivel} className="p-2 text-right tabular-nums">
                        {Math.round(p.pct)} % → <strong>{Math.round(x.post[i].pct)} %</strong>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Insuficiente n={m.n} />}
      </Tarjeta>

      <div className="grid lg:grid-cols-2 gap-6">
        <Tarjeta titulo="Decisiones seguras por caso" nota="Promedio de 0 a 100 en casos completados. La dificultad cambia entre casos.">
          <div className="space-y-2">
            {m.juegoPorCaso.map((x) => (
              <Barra key={x.caso} etiqueta={`Caso ${x.caso}`} titulo={x.nombre} ancho={x.puntaje ?? 0}
                valor={x.puntaje === null ? `n = ${x.n}; faltan datos` : `${n1(x.puntaje)} · n = ${x.n}`} />
            ))}
          </div>
          <p className="text-sm text-slate-600 mt-4">
            Relación juego–mejora (Spearman): <strong>{m.correlacion.rho === null ? '—' : n2(m.correlacion.rho)}</strong>
            {' '}<span className="text-slate-500">n = {m.correlacion.n}{m.correlacion.n < 10 && '; se necesitan 10'}</span>
          </p>
        </Tarjeta>

        <Tarjeta titulo="Errores más frecuentes" nota="Opciones inseguras más elegidas, con al menos 5 jugadores en el paso.">
          {m.errores.length ? (
            <ul className="space-y-3 text-sm">
              {m.errores.map((x) => (
                <li key={x.id}>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-800">«{x.texto}»</span>
                    <strong className="text-slate-900 whitespace-nowrap">{Math.round(x.pct)} %</strong>
                  </div>
                  <div className="text-xs text-slate-500">Caso {x.caso} · paso {x.paso} · n = {x.n}</div>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-500">Aún no hay suficientes decisiones.</p>}
        </Tarjeta>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Tarjeta titulo="Sesgo de abandono" nota="Pre-test de quienes terminaron frente a quienes no. Si difieren mucho, la muestra final no es representativa.">
          <dl className="text-sm divide-y divide-slate-100">
            <Linea t={`Terminaron (n = ${m.sesgo.nTerminaron})`} v={m.sesgo.terminaron === null ? '—' : n1(m.sesgo.terminaron)} />
            <Linea t={`Sin post-test (n = ${m.sesgo.nNo})`} v={m.sesgo.noTerminaron === null ? '—' : n1(m.sesgo.noTerminaron)} />
          </dl>
        </Tarjeta>
        <Tarjeta titulo="Retorno tras recordatorio" nota="Recordatorios seguidos de una decisión en 24 horas. Es asociación, no causa.">
          <p className="text-3xl font-bold text-slate-900">
            {m.recordatorios ? pct(m.recordatorios.volvieron, m.recordatorios.enviados) : '—'}
          </p>
          <p className="text-sm text-slate-500">
            {m.recordatorios ? `${m.recordatorios.volvieron} de ${m.recordatorios.enviados}` : 'Falta la fecha de cada decisión'}
          </p>
        </Tarjeta>
        <Tarjeta titulo="Tiempo por caso" nota="Mediana entre la primera y la última decisión; incluye pausas.">
          <dl className="text-sm divide-y divide-slate-100">
            {m.tiempos ? m.tiempos.map((t) => (
              <Linea key={t.caso} t={`Caso ${t.caso} (n = ${t.n})`} v={t.minutos === null ? '—' : duracion(t.minutos)} />
            )) : <p className="text-slate-500">Falta la fecha de cada decisión</p>}
          </dl>
        </Tarjeta>
      </div>
    </>
  )
}

// ───────────────────────── Seguimiento ─────────────────────────

function Seguimiento({ filas }: { filas: MetricasPanel['seguimiento'] }) {
  const [estado, setEstado] = useState<Estado | 'todos'>('todos')
  const [busqueda, setBusqueda] = useState('')
  const texto = busqueda.trim().toLowerCase()
  const visibles = filas.filter((f) =>
    (estado === 'todos' || f.estado === estado) && (f.codigo ?? '').toLowerCase().includes(texto))

  return (
    <Tarjeta titulo="Participantes" nota="Por código, sin nombres ni puntajes individuales. Primero los que llevan más tiempo sin actividad.">
      <div className="flex flex-wrap gap-2 mb-4">
        {(['todos', ...Object.keys(ESTADOS)] as (Estado | 'todos')[]).map((k) => (
          <button key={k} onClick={() => setEstado(k)} aria-pressed={estado === k}
            className={`px-3 h-9 rounded-full text-sm border ${estado === k ? 'bg-[var(--color-blue-dark)] text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`}>
            {k === 'todos' ? 'Todos' : ESTADOS[k].texto} ({k === 'todos' ? filas.length : filas.filter((f) => f.estado === k).length})
          </button>
        ))}
        <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar código" aria-label="Buscar código"
          className="px-3 h-9 rounded-full text-sm border border-slate-200 bg-white text-slate-800" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left text-slate-800">
          <thead>
            <tr className="border-b text-slate-600">
              <th className="p-2">Código</th><th className="p-2">Estado</th><th className="p-2">Etapa</th>
              <th className="p-2">Casos</th><th className="p-2">Última actividad</th><th className="p-2 text-right">Recordatorios</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => (
              <tr key={f.codigo} className="border-b border-slate-100">
                <td className="p-2 font-mono">{f.codigo}</td>
                <td className="p-2">
                  <span className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full border text-xs font-semibold ${ESTADOS[f.estado].clase}`}>
                    {ESTADOS[f.estado].marca} {ESTADOS[f.estado].texto}
                  </span>
                </td>
                <td className="p-2">{f.etapa}</td>
                <td className="p-2 tabular-nums">{f.casos} de 3</td>
                <td className="p-2 whitespace-nowrap">{f.ultima ? fecha(f.ultima) : '—'}</td>
                <td className="p-2 text-right tabular-nums">{f.recordatorios}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visibles.length === 0 && <p className="text-sm text-slate-500 p-4">No hay participantes con ese filtro.</p>}
      </div>
    </Tarjeta>
  )
}

// ───────────────────────── Piezas ─────────────────────────

function Tarjeta({ titulo, nota, children }: { titulo: string; nota?: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
      <h2 className="text-lg font-display font-bold text-slate-900">{titulo}</h2>
      {nota && <p className="text-sm text-slate-500 mb-4">{nota}</p>}
      {children}
    </section>
  )
}

function Dato({ titulo, valor, nota }: { titulo: string; valor: string; nota: string }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
      <div className="text-sm text-slate-600">{titulo}</div>
      <div className="text-3xl font-bold text-slate-900">{valor}</div>
      <div className="text-xs text-slate-500 mt-1">{nota}</div>
    </div>
  )
}

function Linea({ t, v }: { t: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-slate-600">{t}</dt>
      <dd className="font-semibold text-slate-900 tabular-nums text-right">{v}</dd>
    </div>
  )
}

function Insuficiente({ n }: { n: number }) {
  return <p className="text-sm text-slate-500">Hay {n} personas con ambos tests válidos. Se muestra a partir de 5.</p>
}

function Leyenda({ items }: { items: [string, string][] }) {
  return (
    <div className="flex gap-4 mb-3 text-sm text-slate-700">
      {items.map(([t, c]) => (
        <span key={t} className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-full" style={{ background: c }} /> {t}
        </span>
      ))}
    </div>
  )
}

function Barra({ etiqueta, ancho, valor, titulo }: { etiqueta: string; ancho: number; valor: string; titulo?: string }) {
  return (
    <div className="grid grid-cols-[6rem_1fr_5.5rem] sm:grid-cols-[7.5rem_1fr_9rem] items-center gap-2 sm:gap-3 text-sm py-0.5 rounded hover:bg-slate-50"
      title={`${titulo ?? etiqueta}: ${valor}`}>
      <span className="text-slate-700 truncate">{etiqueta}</span>
      <span className="h-5">
        <span className="block h-full rounded-r" style={{ width: `${ancho}%`, background: POST }} />
      </span>
      <span className="text-slate-900 font-semibold tabular-nums">{valor}</span>
    </div>
  )
}

function Mancuerna({ tema: t, pre, post, diferencia, icInf, icSup }: MetricasPanel['porTema'][number]) {
  return (
    <div className="rounded p-1 hover:bg-slate-50"
      title={`${tema(t)}: ${n1(pre)} → ${n1(post)} (${signo(diferencia)}; IC 95 % ${signo(icInf)} a ${signo(icSup)})`}>
      <div className="flex justify-between text-sm mb-1 gap-2">
        <span className="text-slate-800 font-medium">{tema(t)}</span>
        <span className="text-slate-600 tabular-nums">
          {n1(pre)} → {n1(post)} <strong className="text-slate-900">{signo(diferencia)}</strong>
        </span>
      </div>
      <div className="px-1.5">
        <div className="relative h-4">
          <span className="absolute top-1/2 inset-x-0 h-px bg-slate-200" />
          <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-slate-400"
            style={{ left: `${Math.min(pre, post)}%`, width: `${Math.abs(post - pre)}%` }} />
          {([[pre, PRE], [post, POST]] as const).map(([v, c]) => (
            <span key={c} className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white"
              style={{ left: `${v}%`, background: c }} />
          ))}
        </div>
      </div>
    </div>
  )
}
