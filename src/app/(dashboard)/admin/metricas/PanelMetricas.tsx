'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Download, TriangleAlert } from 'lucide-react'
import type { Estado, MetricasPanel } from '@/lib/metricas'
import Metricas from './Metricas'
import { Tarjeta } from './piezas'

const ESTADOS: Record<Estado, { texto: string; marca: string; clase: string }> = {
  termino: { texto: 'Terminó', marca: '✓', clase: 'bg-green-50 text-green-800 border-green-200' },
  'al-dia': { texto: 'Al día', marca: '●', clase: 'bg-blue-50 text-blue-800 border-blue-200' },
  detenido: { texto: 'Detenido 2–7 días', marca: '▲', clase: 'bg-amber-50 text-amber-900 border-amber-200' },
  inactivo: { texto: 'Inactivo +7 días', marca: '■', clase: 'bg-red-50 text-red-800 border-red-200' },
  'sin-fecha': { texto: 'Sin actividad', marca: '○', clase: 'bg-slate-50 text-slate-700 border-slate-200' },
}

const fecha = (ms: number | string) =>
  new Date(ms).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'medium', timeStyle: 'short' })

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
