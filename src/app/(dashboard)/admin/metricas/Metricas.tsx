import type { MetricasPanel } from '@/lib/metricas'
import { Barra, Chip, Dato, Insuficiente, LeyendaTipos, Linea, Tarjeta, TIPOS, Titulo } from './piezas'

const TEMAS: Record<string, string> = {
  phishing: 'Phishing', ing_social: 'Ingeniería social', credenciales: 'Credenciales', malware: 'Malware',
}
const tema = (t: string) => TEMAS[t] ?? t
const n1 = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)} %` : '—')
const duracion = (min: number) =>
  min < 60 ? `${Math.round(min)} min` : min < 1440 ? `${n1(min / 60)} h` : `${n1(min / 1440)} días`

export default function Metricas({ m }: { m: MetricasPanel }) {
  const registrados = m.embudo[0].n
  const t = m.transicion
  const forma = (x: MetricasPanel['instrumento']['pre']) =>
    `${x.items} ítems · ${x.numOpciones.join('/') || 0} opciones · puntajes ${x.puntajes.join(', ') || '—'}`

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Dato titulo="Participantes" valor={String(registrados)} nota="Sin administradores ni cuentas excluidas" />
        <Dato titulo="Jugaron los 3 casos" valor={String(m.evolucion.n)} nota="Con decisiones registradas" />
        <Dato titulo="Corrigen tras un error" valor={t.trasError >= 5 ? pct(t.corrigen, t.trasError) : '—'}
          nota={`${t.corrigen} de ${t.trasError} decisiones`} />
        <Dato titulo="Con pre y post-test" valor={String(m.conAmbosTests)} nota="Incluye pre-tests marcados" />
      </div>

      <Titulo t="Aprendizaje en el juego" />
      <div className="grid lg:grid-cols-2 gap-6">
        <Tarjeta titulo="Decisiones por riesgo" nota="Reparto promedio por persona en casos completados. «Insegura» incluye «no lo sé».">
          <LeyendaTipos />
          <div className="space-y-4">
            {m.porRiesgo.map((x) => (
              <div key={x.caso}>
                <div className="flex justify-between text-sm mb-1 text-slate-800">
                  <span className="font-medium">{tema(x.tema)} <span className="text-slate-500 font-normal">· caso {x.caso}</span></span>
                  <span className="text-slate-500">n = {x.n}</span>
                </div>
                {x.reparto ? (
                  <div className="flex gap-0.5 h-7">
                    {x.reparto.filter((r) => r.pct > 0).map((r) => (
                      <span key={r.tipo} title={`${tema(x.tema)} · ${TIPOS[r.tipo].texto}: ${n1(r.pct)} %`}
                        className="flex items-center justify-center text-xs font-semibold rounded overflow-hidden whitespace-nowrap"
                        style={{ width: `${r.pct}%`, background: TIPOS[r.tipo].fondo, color: TIPOS[r.tipo].letra }}>
                        {r.pct >= 18 ? `${r.tipo} ${Math.round(r.pct)} %` : r.pct >= 8 ? Math.round(r.pct) : ''}
                      </span>
                    ))}
                  </div>
                ) : <Insuficiente n={x.n} />}
              </div>
            ))}
          </div>
        </Tarjeta>

        <Tarjeta titulo="Evolución de las decisiones" nota={`Decisiones seguras de las mismas ${m.evolucion.n} personas. Cada caso es otro riesgo: la dificultad también cambia.`}>
          {m.evolucion.seguras ? (
            <div className="space-y-2">
              {m.evolucion.seguras.map((x) => (
                <Barra key={x.caso} etiqueta={`Caso ${x.caso}`} titulo={tema(x.tema)} ancho={x.pct}
                  valor={`${Math.round(x.pct)} %`} />
              ))}
            </div>
          ) : <Insuficiente n={m.evolucion.n} />}
          <h4 className="font-semibold text-slate-900 mt-6">Corrección tras un error</h4>
          <p className="text-sm text-slate-500">La decisión siguiente dentro del mismo caso.</p>
          <dl className="text-sm divide-y divide-slate-100">
            <Linea t="Segura después de una insegura" v={t.trasError >= 5 ? `${pct(t.corrigen, t.trasError)} (${t.corrigen} de ${t.trasError})` : '—'} />
            <Linea t="Segura después de una segura" v={t.trasSegura >= 5 ? `${pct(t.mantienen, t.trasSegura)} (${t.mantienen} de ${t.trasSegura})` : '—'} />
          </dl>
          <p className="text-xs text-slate-500 mt-2">Hoy el bot solo explica la última decisión: no lo atribuyas a la retroalimentación.</p>
        </Tarjeta>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Tarjeta titulo="Dificultades persistentes" nota="En cuántos riesgos cada persona tuvo la mitad o más de sus decisiones inseguras.">
          {m.dificultades ? (
            <div className="space-y-2">
              {m.dificultades.map((x) => (
                <Barra key={x.riesgos} etiqueta={x.riesgos === 0 ? 'Ninguno' : x.riesgos === 1 ? '1 riesgo' : `${x.riesgos} riesgos`}
                  ancho={m.evolucion.n ? (100 * x.n) / m.evolucion.n : 0} valor={`${x.n} · ${pct(x.n, m.evolucion.n)}`} />
              ))}
            </div>
          ) : <Insuficiente n={m.evolucion.n} />}
        </Tarjeta>

        <Tarjeta titulo="Rutas más frecuentes" nota="Secuencias que siguieron al menos 2 personas de quienes completaron el caso.">
          <div className="space-y-4">
            {m.rutas.map((r) => (
              <div key={r.caso}>
                <div className="text-sm font-medium text-slate-800 mb-1">{tema(r.tema)}</div>
                {r.top.length ? r.top.map((x) => (
                  <div key={x.clave} className="flex items-center justify-between gap-3 py-0.5 text-sm">
                    <span className="flex flex-wrap gap-1">{x.pasos.map((p, i) => <Chip key={i} t={p} />)}</span>
                    <span className="text-slate-700 tabular-nums whitespace-nowrap">{x.n} de {r.n} · {Math.round(x.pct)} %</span>
                  </div>
                )) : r.n < 5 ? <Insuficiente n={r.n} /> : <p className="text-sm text-slate-500">Ninguna ruta se repite.</p>}
              </div>
            ))}
          </div>
        </Tarjeta>
      </div>

      <Tarjeta titulo="Errores más frecuentes por riesgo" nota="Opciones inseguras más elegidas, con al menos 5 jugadores en el paso.">
        <div className="grid md:grid-cols-3 gap-6">
          {m.errores.map((e) => (
            <div key={e.caso}>
              <h4 className="font-semibold text-slate-900 mb-2">{tema(e.tema)}</h4>
              {e.lista.length ? (
                <ul className="space-y-3 text-sm">
                  {e.lista.map((x) => (
                    <li key={x.id}>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-800">«{x.texto}»</span>
                        <strong className="text-slate-900 whitespace-nowrap">{Math.round(x.pct)} %</strong>
                      </div>
                      <div className="text-xs text-slate-500">Paso {x.paso} · n = {x.n}</div>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-slate-500">Sin errores o sin suficientes datos.</p>}
            </div>
          ))}
        </div>
      </Tarjeta>

      <Titulo t="Conducta declarada y percepción" />
      <div className="grid lg:grid-cols-2 gap-6">
        <Tarjeta titulo="SeBIS: pendiente de verificar" nota="Sin puntajes hasta confirmar ítems, subescalas e ítems inversos. Esto describe el cuestionario, no las respuestas.">
          <dl className="text-sm divide-y divide-slate-100">
            <Linea t="Pre-test" v={forma(m.instrumento.pre)} />
            <Linea t="Post-test" v={forma(m.instrumento.post)} />
            <Linea t="Ítems con el mismo texto" v={String(m.instrumento.coinciden)} />
            <Linea t="¿16 ítems iguales de 1 a 5?" v={m.instrumento.pareceSebis ? '✓ Sí' : '✗ No'} />
          </dl>
        </Tarjeta>
        <Tarjeta titulo="Percepción" nota="La encuesta de percepción (HU9) todavía no existe en la web; solo se puede calcular el NPS.">
          <p className="text-3xl font-bold text-slate-900">
            {m.nps ? `${m.nps.valor > 0 ? '+' : m.nps.valor < 0 ? '−' : ''}${Math.abs(Math.round(m.nps.valor))}` : '—'}
          </p>
          <p className="text-sm text-slate-500">{m.nps ? `NPS de −100 a 100 · n = ${m.nps.n}` : 'Sin suficientes respuestas de 0 a 10'}</p>
        </Tarjeta>
      </div>

      <Titulo t="Contexto del piloto" />
      <div className="grid lg:grid-cols-2 gap-6">
        <Tarjeta titulo="Participación" nota="Describe la muestra; no es un resultado del estudio.">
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
                <Barra key={x.id} etiqueta={`Caso ${x.caso} · paso ${x.paso}`} ancho={(100 * x.n) / m.abandono[0].n} valor={String(x.n)} />
              ))}
            </div>
          ) : <p className="text-sm text-slate-500">Nadie está detenido a mitad de un caso.</p>}
        </Tarjeta>
        <Tarjeta titulo="Tiempo por caso" nota="Mediana entre la primera y la última decisión; incluye pausas.">
          <dl className="text-sm divide-y divide-slate-100">
            {m.tiempos ? m.tiempos.map((x) => (
              <Linea key={x.caso} t={`Caso ${x.caso} (n = ${x.n})`} v={x.minutos === null ? '—' : duracion(x.minutos)} />
            )) : <p className="text-slate-500">Falta la fecha de cada decisión</p>}
          </dl>
        </Tarjeta>
        <Tarjeta titulo="Retorno tras recordatorio" nota="Recordatorios seguidos de una decisión en 24 horas. Es asociación, no causa.">
          <p className="text-3xl font-bold text-slate-900">{m.recordatorios ? pct(m.recordatorios.volvieron, m.recordatorios.enviados) : '—'}</p>
          <p className="text-sm text-slate-500">
            {m.recordatorios ? `${m.recordatorios.volvieron} de ${m.recordatorios.enviados}` : 'Falta la fecha de cada decisión'}
          </p>
        </Tarjeta>
      </div>
    </>
  )
}
