// Cálculo puro de los indicadores del panel: recibe filas, devuelve números.
// Estudio exploratorio: solo estadística descriptiva, sin inferencia.

export const CASOS_DEL_BOT = 3
export const MINIMO_GRUPO = 5 // por debajo no se publican resultados de grupo

const DIA = 24 * 3600_000
const RIESGOS_TESIS = ['ing_social', 'malware', 'phishing']

type Fila = Record<string, unknown>

export interface DatosCrudos {
  participantes: { id: string; user_id: string | null; codigo_participante: string }[]
  perfiles: { id: string; rol: string | null }[]
  contactos: { participante_id: string }[]
  instrumentos: { id: string; tipo: string }[]
  intentos: { id: string; participante_id: string; instrumento_id: string; completado_at: string | null }[]
  respuestas: { intento_id: string; pregunta_id: string; opcion_id: string }[]
  preguntas: { id: string; instrumento_id: string; texto: string; tipo: string; activo: boolean | null }[]
  opciones: { id: string; pregunta_id: string; texto: string; puntaje: number | string; activo: boolean | null }[]
  escenarios: { id: string; nombre: string; tema: string; orden: number | string }[]
  pasos: { id: string; escenario_id: string; orden: number | string }[]
  opcionesDecision: { id: string; paso_id: string; texto_opcion: string; nivel_conocimiento: string }[]
  sesiones: { id: string; participante_id: string; escenario_id: string; estado: string; paso_actual_id: string | null; ultima_actividad_at: string | null }[]
  decisiones: Fila[] // select('*'): no se conoce el nombre de su columna de fecha
  recordatorios: { participante_id: string; enviado_at: string | null }[]
}

// ───────────────────────── Utilidades ─────────────────────────

const media = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length
const pct = (a: number, b: number) => (b ? (100 * a) / b : 0)

function mediana(x: number[]) {
  const o = [...x].sort((a, b) => a - b)
  const m = Math.floor(o.length / 2)
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2
}

function agrupar<T>(filas: T[], clave: (f: T) => string) {
  const m = new Map<string, T[]>()
  for (const f of filas) {
    const k = clave(f)
    const g = m.get(k)
    if (g) g.push(f)
    else m.set(k, [f])
  }
  return m
}

/** La fecha de una decisión, sea cual sea el nombre de su columna. */
function columnaFecha(filas: Fila[]) {
  if (!filas.length) return null
  const claves = Object.keys(filas[0])
  const candidatas = [
    ...['created_at', 'decidido_at', 'registrado_at', 'fecha', 'timestamp'].filter((c) => claves.includes(c)),
    ...claves.filter((c) => /(_at|_en|fecha|timestamp)$/.test(c)),
  ]
  return candidatas.find((c) => filas.every((f) => typeof f[c] === 'string' && !Number.isNaN(Date.parse(f[c] as string)))) ?? null
}

// ───────────────────────── Cálculo ─────────────────────────

export type Estado = 'termino' | 'al-dia' | 'detenido' | 'inactivo' | 'sin-fecha'
/** S = segura, P = parcial, I = insegura (incorrecta o "no lo sé") */
export type Tipo = 'S' | 'P' | 'I'

const tipoDecision = (nivel: string): Tipo => (nivel === 'correcta' ? 'S' : nivel === 'parcial' ? 'P' : 'I')
const proporcion = (j: Tipo[], t: Tipo) => pct(j.filter((x) => x === t).length, j.length)

export function calcular(d: DatosCrudos, ahora: number, codigosExcluidos: string[] = []) {
  const avisos: string[] = []
  const admins = new Set(d.perfiles.filter((p) => p.rol === 'admin').map((p) => p.id))
  const excluidos = new Set(codigosExcluidos)
  const participantes = d.participantes.filter(
    (p) => !(p.user_id && admins.has(p.user_id)) && !excluidos.has(p.codigo_participante)
  )
  const ids = new Set(participantes.map((p) => p.id))

  const escenarios = d.escenarios.map((e) => ({ ...e, orden: Number(e.orden) })).sort((a, b) => a.orden - b.orden)
  const casos = escenarios.filter((e) => e.orden >= 1 && e.orden <= CASOS_DEL_BOT)
  const maxOrden = escenarios.length ? escenarios[escenarios.length - 1].orden : 0
  if (maxOrden > CASOS_DEL_BOT) {
    avisos.push(`Hay un caso con orden ${maxOrden}, pero el bot solo entrega ${CASOS_DEL_BOT}. El post-test exige el último caso, así que está bloqueado para todos.`)
  } else if (casos.length < CASOS_DEL_BOT) {
    avisos.push(`Solo hay ${casos.length} de los ${CASOS_DEL_BOT} casos que entrega el bot.`)
  }
  if (casos.length === CASOS_DEL_BOT && casos.map((c) => c.tema).sort().join() !== RIESGOS_TESIS.join()) {
    avisos.push(`Los casos cubren ${casos.map((c) => c.tema).join(', ')}, pero la tesis define phishing, ingeniería social y malware.`)
  }

  // ── Instrumento: ¿tiene la forma del SeBIS? (describe el cuestionario, no las respuestas) ──
  const tipoInstrumento = new Map(d.instrumentos.map((i) => [i.id, i.tipo]))
  const opcionesDe = agrupar(d.opciones.filter((o) => o.activo !== false), (o) => o.pregunta_id)
  const puntajesDe = (id: string) => (opcionesDe.get(id) ?? []).map((o) => Number(o.puntaje)).sort((a, b) => a - b)
  const itemsDe = (tipo: string) => d.preguntas.filter((p) =>
    p.activo !== false && p.tipo !== 'nps' && tipoInstrumento.get(p.instrumento_id) === tipo)
  const forma = (tipo: string) => {
    const items = itemsDe(tipo)
    const unicos = (x: number[]) => [...new Set(x)].sort((a, b) => a - b)
    return {
      items: items.length,
      numOpciones: unicos(items.map((p) => puntajesDe(p.id).length)),
      puntajes: unicos(items.flatMap((p) => puntajesDe(p.id))),
      likert: items.length === 16 && items.every((p) => puntajesDe(p.id).join() === '1,2,3,4,5'),
    }
  }
  const normal = (t: string) => t.trim().toLowerCase().replace(/ +/g, ' ')
  const textosPost = new Set(itemsDe('post').map((p) => normal(p.texto)))
  const pre = forma('pre'), post = forma('post')
  const coinciden = new Set(itemsDe('pre').map((p) => normal(p.texto)).filter((t) => textosPost.has(t))).size
  const pareceSebis = pre.likert && post.likert && coinciden === 16
  if (!pareceSebis) {
    avisos.push('El pre-test y el post-test no tienen la forma del SeBIS descrita en la tesis (los mismos 16 ítems con puntajes de 1 a 5).')
  }

  const intentos = d.intentos.filter((i) => i.completado_at && ids.has(i.participante_id))
  const intentosDe = agrupar(intentos, (i) => i.participante_id)
  const respuestasDe = agrupar(d.respuestas, (r) => r.intento_id)
  const opcion = new Map(d.opciones.map((o) => [o.id, o]))
  const pregunta = new Map(d.preguntas.map((p) => [p.id, p]))
  const respuestasViejas = intentos.flatMap((i) => respuestasDe.get(i.id) ?? [])
    .filter((r) => opcion.get(r.opcion_id)?.activo === false).length
  if (respuestasViejas) {
    avisos.push(`${respuestasViejas} respuestas usan opciones que después se editaron o eliminaron: no todos contestaron el mismo cuestionario.`)
  }

  const sesionesDe = agrupar(d.sesiones.filter((s) => ids.has(s.participante_id)), (s) => s.participante_id)
  const conTelegram = new Set(d.contactos.map((c) => c.participante_id))
  const recordatoriosDe = agrupar(d.recordatorios.filter((r) => r.enviado_at), (r) => r.participante_id)

  // ── Decisiones: la primera por sesión y paso, en orden ──
  const cFecha = columnaFecha(d.decisiones)
  const fechaDe = (f: Fila) => (cFecha ? Date.parse(f[cFecha] as string) : 0)
  const sesion = new Map(d.sesiones.map((s) => [s.id, s]))
  const paso = new Map(d.pasos.map((p) => [p.id, p]))
  const ordenPaso = (f: Fila) => Number(paso.get(String(f.paso_id))?.orden ?? 0)
  const decisionesValidas = d.decisiones
    .filter((f) => ids.has(sesion.get(String(f.sesion_id))?.participante_id ?? ''))
    .sort((a, b) => fechaDe(a) - fechaDe(b))
  const primeras = [...new Map(
    [...decisionesValidas].reverse().map((f) => [`${f.sesion_id}|${f.paso_id}`, f] as const)
  ).values()].sort((a, b) => fechaDe(a) - fechaDe(b) || ordenPaso(a) - ordenPaso(b))
  const repetidas = decisionesValidas.length - primeras.length
  if (repetidas) avisos.push(`Se ignoraron ${repetidas} decisiones repetidas sobre el mismo paso (se cuenta la primera).`)

  const opcionDecision = new Map(d.opcionesDecision.map((o) => [o.id, o]))
  const clasificadas = primeras.flatMap((f) => {
    const o = opcionDecision.get(String(f.opcion_id))
    return o ? [{ f, o, sesionId: String(f.sesion_id), pasoId: String(f.paso_id), tipo: tipoDecision(o.nivel_conocimiento) }] : []
  })
  const huerfanas = primeras.length - clasificadas.length
  if (huerfanas) avisos.push(`${huerfanas} decisiones apuntan a opciones que ya no existen y no se cuentan.`)
  const decisionesDe = agrupar(clasificadas, (x) => x.sesionId)

  // ── Una fila por participante ──
  const filas = participantes.map((p) => {
    const misIntentos = intentosDe.get(p.id) ?? []
    const hizo = (tipo: string) => misIntentos.some((i) => tipoInstrumento.get(i.instrumento_id) === tipo)
    const sesiones = sesionesDe.get(p.id) ?? []

    // Secuencia de decisiones de cada caso completado; null si no lo completó.
    const juego = casos.map((c) => {
      const s = sesiones.find((x) => x.escenario_id === c.id && x.estado === 'completada')
      return s ? (decisionesDe.get(s.id) ?? []).map((x) => x.tipo) : null
    })
    const completados = juego.filter((j) => j !== null).length

    // Nadie puede hacer legítimamente el pre-test después de terminar un caso.
    const preSospechoso = misIntentos.some((i) =>
      tipoInstrumento.get(i.instrumento_id) === 'pre' &&
      sesiones.some((s) => s.estado === 'completada' && s.ultima_actividad_at &&
        Date.parse(i.completado_at!) > Date.parse(s.ultima_actividad_at)))

    const fechas = [...sesiones.map((s) => s.ultima_actividad_at), ...misIntentos.map((i) => i.completado_at)]
      .filter((f): f is string => !!f).map((f) => Date.parse(f))
    const ultima = fechas.length ? Math.max(...fechas) : null

    const enCurso = casos.find((c) => sesiones.some((s) => s.escenario_id === c.id && s.estado === 'en_curso'))
    const telegram = conTelegram.has(p.id)
    const etapa = hizo('post') ? 'Terminó'
      : casos.length > 0 && completados === casos.length ? 'Falta el post-test'
      : enCurso ? `Caso ${enCurso.orden} en curso`
      : completados ? `Espera el caso ${completados + 1}`
      : !hizo('pre') ? 'Sin pre-test'
      : !telegram ? 'Sin vincular Telegram' : 'Telegram vinculado'

    const estado: Estado = hizo('post') ? 'termino'
      : ultima === null ? 'sin-fecha'
      : ahora - ultima <= 2 * DIA ? 'al-dia'
      : ahora - ultima <= 7 * DIA ? 'detenido' : 'inactivo'

    const puntos = new Map<string, number>() // pregunta → puntaje tal como está en la base
    for (const r of misIntentos.flatMap((i) => respuestasDe.get(i.id) ?? [])) {
      const o = opcion.get(r.opcion_id)
      if (o) puntos.set(r.pregunta_id, Number(o.puntaje))
    }

    return {
      id: p.id, codigo: p.codigo_participante, etapa, estado, ultima, completados,
      recordatorios: recordatoriosDe.get(p.id)?.length ?? 0,
      hizoPre: hizo('pre'), telegram, hizoPost: hizo('post'), preSospechoso, juego, puntos,
    }
  })

  const sospechosos = filas.filter((f) => f.preSospechoso).length
  if (sospechosos) avisos.push(`${sospechosos} pre-tests se enviaron después de terminar un caso y quedan marcados en el CSV. Puede haber otros que no se detectan.`)

  // ── Decisiones por riesgo y rutas (casos completados) ──
  const secuencias = casos.map((_, i) => filas.map((f) => f.juego[i]).filter((j): j is Tipo[] => !!j && j.length > 0))
  const porRiesgo = casos.map((c, i) => ({
    caso: c.orden, tema: c.tema, n: secuencias[i].length,
    reparto: secuencias[i].length >= MINIMO_GRUPO
      ? (['S', 'P', 'I'] as const).map((t) => ({ tipo: t, pct: media(secuencias[i].map((j) => proporcion(j, t))) })) : null,
  }))
  const rutas = casos.map((c, i) => ({
    caso: c.orden, tema: c.tema, n: secuencias[i].length,
    top: secuencias[i].length < MINIMO_GRUPO ? [] : [...agrupar(secuencias[i], (j) => j.join(''))]
      .map(([clave, g]) => ({ clave, pasos: g[0], n: g.length, pct: pct(g.length, secuencias[i].length) }))
      .filter((r) => r.n >= 2) // una ruta única identificaría a una persona
      .sort((a, b) => b.n - a.n || a.clave.localeCompare(b.clave)).slice(0, 3),
  }))

  // ── Mismas personas en los tres casos: evolución y dificultades persistentes ──
  const completos = filas.filter((f) => casos.length === CASOS_DEL_BOT && f.juego.every((j) => j && j.length > 0))
  const suficientes = completos.length >= MINIMO_GRUPO
  const evolucion = {
    n: completos.length,
    seguras: suficientes
      ? casos.map((c, i) => ({ caso: c.orden, tema: c.tema, pct: media(completos.map((f) => proporcion(f.juego[i]!, 'S'))) })) : null,
  }
  // Dificultad en un riesgo: la mitad o más de sus decisiones fueron inseguras.
  const dificultades = suficientes ? [0, 1, 2, 3].map((k) => ({
    riesgos: k, n: completos.filter((f) => f.juego.filter((j) => proporcion(j!, 'I') >= 50).length === k).length,
  })) : null

  // ── Corrección tras un error: la decisión siguiente dentro del mismo caso ──
  const transicion = { trasError: 0, corrigen: 0, trasSegura: 0, mantienen: 0 }
  for (const ds of decisionesDe.values()) {
    for (let i = 0; i + 1 < ds.length; i++) {
      const sigue = ds[i + 1].tipo === 'S' ? 1 : 0
      if (ds[i].tipo === 'I') { transicion.trasError++; transicion.corrigen += sigue }
      if (ds[i].tipo === 'S') { transicion.trasSegura++; transicion.mantienen += sigue }
    }
  }

  // ── Errores frecuentes por riesgo ──
  const errores = casos.map((c) => {
    const delCaso = clasificadas.filter((x) => paso.get(x.pasoId)?.escenario_id === c.id)
    const lista = [...agrupar(delCaso, (x) => x.pasoId)].flatMap(([pasoId, xs]) => (xs.length < MINIMO_GRUPO ? [] :
      [...agrupar(xs, (x) => x.o.id)].flatMap(([id, e]) => (e[0].tipo !== 'I' ? [] : [{
        id, paso: Number(paso.get(pasoId)!.orden), texto: e[0].o.texto_opcion, pct: pct(e.length, xs.length), n: xs.length,
      }]))))
    return { caso: c.orden, tema: c.tema, lista: lista.sort((a, b) => b.pct - a.pct).slice(0, 3) }
  })

  // ── Contexto de la muestra ──
  const cuenta = (f: (x: (typeof filas)[number]) => boolean) => filas.filter(f).length
  const embudo = [
    { etapa: 'Registro', n: filas.length },
    { etapa: 'Pre-test', n: cuenta((f) => f.hizoPre) },
    { etapa: 'Telegram', n: cuenta((f) => f.telegram) },
    ...casos.map((c, i) => ({ etapa: `Caso ${c.orden}`, n: cuenta((f) => f.juego[i] !== null) })),
    { etapa: 'Post-test', n: cuenta((f) => f.hizoPost) },
  ]

  const ordenCaso = new Map(escenarios.map((e) => [e.id, e.orden]))
  const detenidas = d.sesiones.filter((s) => ids.has(s.participante_id) && s.estado === 'en_curso' && s.paso_actual_id &&
    s.ultima_actividad_at && ahora - Date.parse(s.ultima_actividad_at) > 2 * DIA)
  const abandono = [...agrupar(detenidas, (s) => s.paso_actual_id!)].flatMap(([id, ss]) => {
    const pa = paso.get(id)
    return pa ? [{ id, caso: ordenCaso.get(pa.escenario_id) ?? 0, paso: Number(pa.orden), n: ss.length }] : []
  }).sort((a, b) => b.n - a.n).slice(0, 8)

  let recordatorios: { enviados: number; volvieron: number } | null = null
  let tiempos: { caso: number; n: number; minutos: number | null }[] | null = null
  if (cFecha) {
    const fechasDe = agrupar(decisionesValidas, (f) => sesion.get(String(f.sesion_id))!.participante_id)
    const evaluables = d.recordatorios.filter((r) =>
      r.enviado_at && ids.has(r.participante_id) && ahora - Date.parse(r.enviado_at) >= DIA)
    recordatorios = {
      enviados: evaluables.length,
      volvieron: evaluables.filter((r) => {
        const t = Date.parse(r.enviado_at!)
        return (fechasDe.get(r.participante_id) ?? []).some((f) => fechaDe(f) > t && fechaDe(f) <= t + DIA)
      }).length,
    }
    tiempos = casos.map((c) => {
      const m = d.sesiones
        .filter((s) => ids.has(s.participante_id) && s.escenario_id === c.id && s.estado === 'completada')
        .map((s) => (decisionesDe.get(s.id) ?? []).map((x) => fechaDe(x.f)))
        .filter((f) => f.length >= 2)
        .map((f) => (Math.max(...f) - Math.min(...f)) / 60_000)
      return { caso: c.orden, n: m.length, minutos: m.length >= MINIMO_GRUPO ? mediana(m) : null }
    })
  } else {
    avisos.push('No hay fecha por decisión: el orden se toma del número de paso, que puede no coincidir con el camino real, y no se calculan tiempos ni retorno tras recordatorio.')
  }

  const notas = intentos
    .filter((i) => tipoInstrumento.get(i.instrumento_id) === 'post')
    .flatMap((i) => respuestasDe.get(i.id) ?? [])
    .filter((r) => pregunta.get(r.pregunta_id)?.tipo === 'nps')
    .map((r) => opcion.get(r.opcion_id)?.texto.trim() ?? '')
    .filter((t) => /^(10|[0-9])$/.test(t)).map(Number)
  const nps = notas.length >= MINIMO_GRUPO
    ? { valor: pct(notas.filter((x) => x >= 9).length, notas.length) - pct(notas.filter((x) => x <= 6).length, notas.length), n: notas.length }
    : null

  const itemsCsv = (['pre', 'post'] as const).flatMap((tipo) => itemsDe(tipo)
    .sort((a, b) => a.texto.localeCompare(b.texto))
    .map((p, i) => ({ id: p.id, columna: `${tipo}_${String(i + 1).padStart(2, '0')}: ${p.texto}` })))

  return {
    avisos, instrumento: { pre, post, coinciden, pareceSebis },
    conAmbosTests: cuenta((f) => f.hizoPre && f.hizoPost),
    porRiesgo, evolucion, dificultades, transicion, rutas, errores,
    embudo, abandono, recordatorios, tiempos, nps,
    seguimiento: filas.map((f) => ({
      codigo: f.codigo, etapa: f.etapa, estado: f.estado, ultima: f.ultima,
      casos: f.completados, recordatorios: f.recordatorios,
    })).sort((a, b) => Number(a.estado === 'termino') - Number(b.estado === 'termino') || (a.ultima ?? 0) - (b.ultima ?? 0)),
    exportacion: {
      casos: casos.map((c) => ({ orden: c.orden, tema: c.tema })),
      items: itemsCsv.map((x) => x.columna),
      filas: filas.map((f) => ({
        id: f.id, etapa: f.etapa, casos: f.completados, recordatorios: f.recordatorios, preMarcado: f.preSospechoso,
        rutas: f.juego.map((j) => (j ? j.join('') : '')),
        seguras: f.juego.map((j) => (j && j.length ? proporcion(j, 'S') : null)),
        items: itemsCsv.map((x) => f.puntos.get(x.id) ?? null),
      })),
    },
  }
}

export type Metricas = ReturnType<typeof calcular>
/** Lo que llega al navegador: sin datos individuales de respuestas ni decisiones. */
export type MetricasPanel = Omit<Metricas, 'exportacion'>
