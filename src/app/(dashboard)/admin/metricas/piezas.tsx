import type { Tipo } from '@/lib/metricas'

const AZUL = 'var(--color-blue-royal)'

// Letra y texto siempre visibles: el color nunca es la única pista.
export const TIPOS: Record<Tipo, { texto: string; fondo: string; letra: string }> = {
  S: { texto: 'Segura', fondo: 'var(--color-blue-dark)', letra: '#fff' },
  P: { texto: 'Parcial', fondo: '#cbd5e1', letra: '#0f172a' },
  I: { texto: 'Insegura', fondo: 'var(--color-orange-neon)', letra: '#0f172a' },
}

export function Tarjeta({ titulo, nota, children }: { titulo: string; nota?: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
      <h3 className="text-lg font-display font-bold text-slate-900">{titulo}</h3>
      {nota && <p className="text-sm text-slate-500 mb-4">{nota}</p>}
      {children}
    </section>
  )
}

export function Titulo({ t }: { t: string }) {
  return <h2 className="text-xl font-display font-bold text-[var(--color-blue-dark)] pt-2">{t}</h2>
}

export function Dato({ titulo, valor, nota }: { titulo: string; valor: string; nota: string }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
      <div className="text-sm text-slate-600">{titulo}</div>
      <div className="text-3xl font-bold text-slate-900">{valor}</div>
      <div className="text-xs text-slate-500 mt-1">{nota}</div>
    </div>
  )
}

export function Linea({ t, v }: { t: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-slate-600">{t}</dt>
      <dd className="font-semibold text-slate-900 tabular-nums text-right">{v}</dd>
    </div>
  )
}

export function Insuficiente({ n }: { n: number }) {
  return <p className="text-sm text-slate-500">n = {n}. Se muestra a partir de 5 personas.</p>
}

export function Barra({ etiqueta, ancho, valor, titulo }: { etiqueta: string; ancho: number; valor: string; titulo?: string }) {
  return (
    <div className="grid grid-cols-[6rem_1fr_5.5rem] sm:grid-cols-[7.5rem_1fr_7.5rem] items-center gap-2 sm:gap-3 text-sm py-0.5 rounded hover:bg-slate-50"
      title={`${titulo ?? etiqueta}: ${valor}`}>
      <span className="text-slate-700 truncate">{etiqueta}</span>
      <span className="h-5">
        <span className="block h-full rounded-r" style={{ width: `${ancho}%`, background: AZUL }} />
      </span>
      <span className="text-slate-900 font-semibold tabular-nums">{valor}</span>
    </div>
  )
}

export function Chip({ t }: { t: Tipo }) {
  return (
    <span title={TIPOS[t].texto} className="inline-flex h-6 w-6 items-center justify-center rounded text-xs font-bold"
      style={{ background: TIPOS[t].fondo, color: TIPOS[t].letra }}>{t}</span>
  )
}

export function LeyendaTipos() {
  return (
    <div className="flex flex-wrap gap-4 mb-3 text-sm text-slate-700">
      {(Object.keys(TIPOS) as Tipo[]).map((t) => (
        <span key={t} className="inline-flex items-center gap-2"><Chip t={t} /> {TIPOS[t].texto}</span>
      ))}
    </div>
  )
}
