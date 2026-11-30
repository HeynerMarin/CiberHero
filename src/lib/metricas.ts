// Cálculo puro de los indicadores del panel: recibe filas, devuelve números.
// Sin acceso a red ni a base de datos, para poder comprobarlo con datos ficticios.

export const CASOS_DEL_BOT = 3
export const MINIMO_GRUPO = 5 // por debajo no se publican resultados de grupo

const HORA = 3600_000
const DIA = 24 * HORA

type Fila = Record<string, unknown>

export interface DatosCrudos {
  participantes: { id: string; user_id: string | null; codigo_participante: string }[]
  perfiles: { id: string; rol: string | null }[]
  contactos: { participante_id: string }[]
  instrumentos: { id: string; tipo: string }[]
  intentos: { id: string; participante_id: string; instrumento_id: string; completado_at: string | null }[]
  respuestas: { intento_id: string; pregunta_id: string; opcion_id: string }[]
  preguntas: { id: string; instrumento_id: string; tema: string; tipo: string }[]
  opciones: { id: string; pregunta_id: string; texto: string; nivel_conocimiento: string; puntaje: number | string; activo: boolean | null }[]
  escenarios: { id: string; nombre: string; orden: number | string }[]
  pasos: { id: string; escenario_id: string; orden: number | string }[]
  opcionesDecision: { id: string; paso_id: string; texto_opcion: string; nivel_conocimiento: string; puntaje: number | string }[]
  sesiones: { id: string; participante_id: string; escenario_id: string; estado: string; paso_actual_id: string | null; ultima_actividad_at: string | null }[]
  decisiones: Fila[] // select('*'): no se conoce el nombre de su columna de fecha
  recordatorios: { participante_id: string; enviado_at: string | null }[]
}

// ───────────────────────── Estadística ─────────────────────────

export const media = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length

export function mediana(x: number[]) {
  const o = [...x].sort((a, b) => a - b)
  const m = Math.floor(o.length / 2)
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2
}

export function desviacion(x: number[]) {
  const m = media(x)
  return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1))
}

const T975 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131,
  2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042]
const t975 = (gl: number) => (gl <= 30 ? T975[gl - 1] : 1.95996 + 2.3722 / gl + 2.8225 / gl ** 2)

/** Rangos con promedio en los empates. */
export function rangos(x: number[]) {
  const orden = x.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v)
  const r = new Array<number>(x.length)
  for (let i = 0; i < orden.length;) {
    let j = i
    while (j + 1 < orden.length && Math.abs(orden[j + 1].v - orden[i].v) < 1e-9) j++
    for (let k = i; k <= j; k++) r[orden[k].i] = (i + j) / 2 + 1
    i = j + 1
  }
  return r
}

/** Wilcoxon de rangos con signo, bilateral y exacto (descarta diferencias cero). */
export function wilcoxon(diferencias: number[]) {
  const d = diferencias.filter((v) => Math.abs(v) > 1e-9)
  if (d.length === 0) return null
  const dobles = rangos(d.map(Math.abs)).map((r) => Math.round(r * 2)) // enteros aunque haya empates
  const total = dobles.reduce((a, b) => a + b, 0)
  const positivos = dobles.reduce((s, r, i) => s + (d[i] > 0 ? r : 0), 0)

  let prob = new Float64Array(total + 1)
  prob[0] = 1
  for (const r of dobles) {
    const sig = new Float64Array(total + 1)
    for (let s = 0; s <= total; s++) {
      if (prob[s] === 0) continue
      sig[s] += prob[s] / 2
      sig[s + r] += prob[s] / 2
    }
    prob = sig
  }
  const extremo = Math.min(positivos, total - positivos)
  let cola = 0
  for (let s = 0; s <= extremo; s++) cola += prob[s]
  return { p: Math.min(1, 2 * cola), r: (2 * positivos - total) / total }
}

export function spearman(x: number[], y: number[]) {
  const a = rangos(x), b = rangos(y)
  const ma = media(a), mb = media(b)
  let num = 0, da = 0, db = 0
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb)
    da += (a[i] - ma) ** 2
    db += (b[i] - mb) ** 2
  }
  return da && db ? num / Math.sqrt(da * db) : null
}

// ───────────────────────── Utilidades ─────────────────────────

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

const pct = (a: number, b: number) => (b ? (100 * a) / b : 0)

// ───────────────────────── Cálculo ─────────────────────────

export type Estado = 'termino' | 'al-dia' | 'detenido' | 'inactivo' | 'sin-fecha'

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

  // ── Puntajes de los tests (0–100) ──
  const tipoInstrumento = new Map(d.instrumentos.map((i) => [i.id, i.tipo]))
  const pregunta = new Map(d.preguntas.map((p) => [p.id, p]))
  const opcion = new Map(d.opciones.map((o) => [o.id, o]))
  const maximo = new Map<string, number>()
  for (const o of d.opciones) {
    maximo.set(o.pregunta_id, Math.max(maximo.get(o.pregunta_id) ?? 0, Number(o.puntaje)))
  }

  const intentos = d.intentos.filter((i) => i.completado_at && ids.has(i.participante_id))
  const respuestasDe = agrupar(d.respuestas, (r) => r.intento_id)

  type Puntos = { temas: Map<string, number>; niveles: Map<string, Map<string, number>> }
  const puntuar = (participanteId: string, tipo: string): Puntos | null => {
    const porTema = new Map<string, number[]>()
    const niveles = new Map<string, Map<string, number>>()
    for (const intento of intentosDe.get(participanteId) ?? []) {
      if (tipoInstrumento.get(intento.instrumento_id) !== tipo) continue
      for (const r of respuestasDe.get(intento.id) ?? []) {
        const p = pregunta.get(r.pregunta_id), o = opcion.get(r.opcion_id)
        if (!p || !o || p.tipo === 'nps') continue
        const tope = maximo.get(p.id) ?? 0
        if (tope <= 0) continue
        porTema.set(p.tema, [...(porTema.get(p.tema) ?? []), (100 * Number(o.puntaje)) / tope])
        const n = niveles.get(p.tema) ?? new Map<string, number>()
        n.set(o.nivel_conocimiento, (n.get(o.nivel_conocimiento) ?? 0) + 1)
        niveles.set(p.tema, n)
      }
    }
    if (porTema.size === 0) return null
    return { temas: new Map([...porTema].map(([t, v]) => [t, media(v)])), niveles }
  }
  const intentosDe = agrupar(intentos, (i) => i.participante_id)

  const respuestasViejas = intentos.flatMap((i) => respuestasDe.get(i.id) ?? [])
    .filter((r) => opcion.get(r.opcion_id)?.activo === false).length
  if (respuestasViejas) {
    avisos.push(`${respuestasViejas} respuestas usan opciones que después se editaron o eliminaron: no todos contestaron el mismo cuestionario.`)
  }

  const sesionesDe = agrupar(d.sesiones.filter((s) => ids.has(s.participante_id)), (s) => s.participante_id)
  const conTelegram = new Set(d.contactos.map((c) => c.participante_id))
  const recordatoriosDe = agrupar(d.recordatorios.filter((r) => r.enviado_at), (r) => r.participante_id)

  // ── Decisiones del juego: la primera por sesión y paso ──
  const cFecha = columnaFecha(d.decisiones)
  const fechaDe = (f: Fila) => (cFecha ? Date.parse(f[cFecha] as string) : 0)
  const sesion = new Map(d.sesiones.map((s) => [s.id, s]))
  const decisionesValidas = d.decisiones
    .filter((f) => ids.has(sesion.get(String(f.sesion_id))?.participante_id ?? ''))
    .sort((a, b) => fechaDe(a) - fechaDe(b))
  const primeras = [...new Map(
    [...decisionesValidas].reverse().map((f) => [`${f.sesion_id}|${f.paso_id}`, f] as const)
  ).values()]
  const repetidas = decisionesValidas.length - primeras.length
  if (repetidas) avisos.push(`Se ignoraron ${repetidas} decisiones repetidas sobre el mismo paso (se cuenta la primera).`)

  const opcionDecision = new Map(d.opcionesDecision.map((o) => [o.id, o]))
  const maximoPaso = new Map<string, number>()
  for (const o of d.opcionesDecision) {
    maximoPaso.set(o.paso_id, Math.max(maximoPaso.get(o.paso_id) ?? 0, Number(o.puntaje)))
  }
  const puntosDecision = (f: Fila) => {
    const o = opcionDecision.get(String(f.opcion_id))
    const tope = maximoPaso.get(String(f.paso_id)) ?? 0
    return o && tope > 0 ? (100 * Number(o.puntaje)) / tope : null
  }
  const huerfanas = primeras.filter((f) => !opcionDecision.has(String(f.opcion_id))).length
  if (huerfanas) avisos.push(`${huerfanas} decisiones apuntan a opciones que ya no existen.`)

  const decisionesDe = agrupar(primeras, (f) => String(f.sesion_id))
  const puntajeJuego = (participanteId: string, escenarioId: string) => {
    const pts = (sesionesDe.get(participanteId) ?? [])
      .filter((s) => s.escenario_id === escenarioId && s.estado === 'completada')
      .flatMap((s) => decisionesDe.get(s.id) ?? [])
      .map(puntosDecision).filter((v): v is number => v !== null)
    return pts.length ? media(pts) : null
  }

  // ── Temas comparables ──
  const temasDe = (tipo: string) => new Set(
    d.preguntas.filter((p) => p.tipo !== 'nps' && tipoInstrumento.get(p.instrumento_id) === tipo).map((p) => p.tema)
  )
  const temasPre = temasDe('pre'), temasPost = temasDe('post')
  const temas = [...temasPre].filter((t) => temasPost.has(t)).sort()
  const soloUno = [...new Set([...temasPre, ...temasPost])].filter((t) => !temas.includes(t))
  if (soloUno.length) avisos.push(`Temas que no están en ambos tests y quedan fuera de la comparación: ${soloUno.join(', ')}.`)

  // ── Una fila por participante ──
  const filas = participantes.map((p) => {
    const pre = puntuar(p.id, 'pre'), post = puntuar(p.id, 'post')
    const misIntentos = intentosDe.get(p.id) ?? []
    const hizo = (tipo: string) => misIntentos.some((i) => tipoInstrumento.get(i.instrumento_id) === tipo)
    const sesiones = sesionesDe.get(p.id) ?? []
    const completados = casos.filter((c) => sesiones.some((s) => s.escenario_id === c.id && s.estado === 'completada'))

    // Nadie puede hacer legítimamente el pre-test después de terminar un caso.
    const preSospechoso = misIntentos.some((i) =>
      tipoInstrumento.get(i.instrumento_id) === 'pre' &&
      sesiones.some((s) => s.estado === 'completada' && s.ultima_actividad_at &&
        Date.parse(i.completado_at!) > Date.parse(s.ultima_actividad_at)))

    const total = (x: Puntos | null) => {
      const v = temas.map((t) => x?.temas.get(t)).filter((n): n is number => n !== undefined)
      return temas.length && v.length === temas.length ? media(v) : null
    }

    const fechas = [...sesiones.map((s) => s.ultima_actividad_at), ...misIntentos.map((i) => i.completado_at)]
      .filter((f): f is string => !!f).map((f) => Date.parse(f))
    const ultima = fechas.length ? Math.max(...fechas) : null

    const enCurso = casos.find((c) => sesiones.some((s) => s.escenario_id === c.id && s.estado === 'en_curso'))
    const telegram = conTelegram.has(p.id)
    const etapa = hizo('post') ? 'Terminó'
      : casos.length > 0 && completados.length === casos.length ? 'Falta el post-test'
      : enCurso ? `Caso ${enCurso.orden} en curso`
      : completados.length ? `Espera el caso ${completados.length + 1}`
      : !hizo('pre') ? 'Sin pre-test'
      : !telegram ? 'Sin vincular Telegram' : 'Telegram vinculado'

    const estado: Estado = hizo('post') ? 'termino'
      : ultima === null ? 'sin-fecha'
      : ahora - ultima <= 2 * DIA ? 'al-dia'
      : ahora - ultima <= 7 * DIA ? 'detenido' : 'inactivo'

    return {
      id: p.id, codigo: p.codigo_participante, etapa, estado, ultima,
      casosCompletados: completados.length,
      recordatorios: recordatoriosDe.get(p.id)?.length ?? 0,
      registro: true, hizoPre: hizo('pre'), telegram, hizoPost: hizo('post'),
      completo: casos.map((c) => completados.includes(c)),
      preSospechoso, pre, post, preTotal: total(pre), postTotal: total(post),
      juego: casos.map((c) => puntajeJuego(p.id, c.id)),
    }
  })

  const sospechosos = filas.filter((f) => f.preSospechoso).length
  if (sospechosos) avisos.push(`${sospechosos} pre-tests se enviaron después de terminar un caso: se excluyen de los análisis con puntaje inicial. Puede haber otros que no se detectan.`)

  // ── A. Efectividad ──
  const pares = filas.flatMap((f) => !f.preSospechoso && f.preTotal !== null && f.postTotal !== null
    ? [{ ...f, a: f.preTotal, b: f.postTotal, dif: f.postTotal - f.preTotal }] : [])
  const n = pares.length
  const visible = n >= MINIMO_GRUPO

  const resumenDif = (dif: number[]) => {
    const m = media(dif), s = desviacion(dif), margen = (t975(dif.length - 1) * s) / Math.sqrt(dif.length)
    return { diferencia: m, icInf: m - margen, icSup: m + margen, dz: s > 1e-9 ? m / s : null }
  }

  const difs = pares.map((p) => p.dif)
  const ganancias = pares.filter((p) => p.a < 100 - 1e-9).map((p) => (p.b - p.a) / (100 - p.a))
  const efectividad = visible ? {
    pre: media(pares.map((p) => p.a)),
    post: media(pares.map((p) => p.b)),
    ...resumenDif(difs),
    wilcoxon: wilcoxon(difs),
    mejoran: difs.filter((x) => x > 1e-9).length,
    igual: difs.filter((x) => Math.abs(x) <= 1e-9).length,
    bajan: difs.filter((x) => x < -1e-9).length,
    ganancia: ganancias.length >= MINIMO_GRUPO ? media(ganancias) : null,
    gananciaN: ganancias.length,
  } : null

  const porTema = visible ? temas.map((tema) => ({
    tema,
    pre: media(pares.map((p) => p.pre!.temas.get(tema)!)),
    post: media(pares.map((p) => p.post!.temas.get(tema)!)),
    ...resumenDif(pares.map((p) => p.post!.temas.get(tema)! - p.pre!.temas.get(tema)!)),
  })) : []

  const NIVELES = ['correcta', 'parcial', 'incorrecta', 'desconocimiento'] as const
  const proporciones = (campo: 'pre' | 'post', tema: string) => {
    const cuenta = NIVELES.map((nv) => pares.reduce((s, p) => s + (p[campo]!.niveles.get(tema)?.get(nv) ?? 0), 0))
    const t = cuenta.reduce((a, b) => a + b, 0)
    return NIVELES.map((nivel, i) => ({ nivel, pct: pct(cuenta[i], t) }))
  }
  const niveles = visible ? temas.map((tema) => ({
    tema, pre: proporciones('pre', tema), post: proporciones('post', tema),
  })) : []

  // ── B. Juego ──
  const juegoPorCaso = casos.map((c, i) => {
    const v = filas.map((f) => f.juego[i]).filter((x): x is number => x !== null)
    return { caso: c.orden, nombre: c.nombre, n: v.length, puntaje: v.length >= MINIMO_GRUPO ? media(v) : null }
  })

  const paso = new Map(d.pasos.map((p) => [p.id, p]))
  const ordenCaso = new Map(escenarios.map((e) => [e.id, e.orden]))
  const errores = [...agrupar(primeras, (f) => String(f.paso_id))].flatMap(([pasoId, fs]) => {
    if (fs.length < MINIMO_GRUPO) return []
    const pa = paso.get(pasoId)
    return [...agrupar(fs, (f) => String(f.opcion_id))].flatMap(([opId, elegidas]) => {
      const o = opcionDecision.get(opId)
      if (!pa || !o || !['incorrecta', 'desconocimiento'].includes(o.nivel_conocimiento)) return []
      return [{
        id: opId, caso: ordenCaso.get(pa.escenario_id) ?? 0, paso: Number(pa.orden), texto: o.texto_opcion,
        pct: pct(elegidas.length, fs.length), n: fs.length,
      }]
    })
  }).sort((a, b) => b.pct - a.pct).slice(0, 8)

  const conJuego = pares.flatMap((p) => {
    const v = p.juego.filter((x): x is number => x !== null)
    return v.length ? [{ juego: media(v), dif: p.dif }] : []
  })
  const correlacion = conJuego.length >= 10
    ? { rho: spearman(conJuego.map((x) => x.juego), conJuego.map((x) => x.dif)), n: conJuego.length }
    : { rho: null, n: conJuego.length }

  // ── C. Participación ──
  const cuenta = (f: (x: (typeof filas)[number]) => boolean) => filas.filter(f).length
  const embudo = [
    { etapa: 'Registro', n: filas.length },
    { etapa: 'Pre-test', n: cuenta((f) => f.hizoPre) },
    { etapa: 'Telegram', n: cuenta((f) => f.telegram) },
    ...casos.map((c, i) => ({ etapa: `Caso ${c.orden}`, n: cuenta((f) => f.completo[i]) })),
    { etapa: 'Post-test', n: cuenta((f) => f.hizoPost) },
  ]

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
        .map((s) => (decisionesDe.get(s.id) ?? []).map(fechaDe))
        .filter((f) => f.length >= 2)
        .map((f) => (Math.max(...f) - Math.min(...f)) / 60_000)
      return { caso: c.orden, n: m.length, minutos: m.length >= MINIMO_GRUPO ? mediana(m) : null }
    })
  } else {
    avisos.push('No hay fecha por decisión: no se pueden calcular el tiempo por caso ni el retorno tras recordatorio.')
  }

  // ── D. Validez ──
  const basePre = filas.filter((f) => !f.preSospechoso && f.preTotal !== null)
  const terminaron = basePre.filter((f) => f.hizoPost).map((f) => f.preTotal!)
  const noTerminaron = basePre.filter((f) => !f.hizoPost).map((f) => f.preTotal!)
  const sesgo = {
    nTerminaron: terminaron.length, nNo: noTerminaron.length,
    terminaron: terminaron.length >= MINIMO_GRUPO ? media(terminaron) : null,
    noTerminaron: noTerminaron.length >= MINIMO_GRUPO ? media(noTerminaron) : null,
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

  return {
    avisos, temas, n, efectividad, porTema, niveles,
    juegoPorCaso, errores, correlacion,
    embudo, abandono, recordatorios, tiempos,
    sesgo, nps, npsN: notas.length,
    seguimiento: filas.map((f) => ({
      codigo: f.codigo, etapa: f.etapa, estado: f.estado, ultima: f.ultima,
      casos: f.casosCompletados, recordatorios: f.recordatorios,
    })).sort((a, b) => Number(a.estado === 'termino') - Number(b.estado === 'termino') || (a.ultima ?? 0) - (b.ultima ?? 0)),
    exportacion: filas.map((f) => ({
      id: f.id, etapa: f.etapa, casos: f.casosCompletados, recordatorios: f.recordatorios,
      preExcluido: f.preSospechoso, preTotal: f.preTotal, postTotal: f.postTotal,
      temas: temas.map((t) => ({ tema: t, pre: f.pre?.temas.get(t) ?? null, post: f.post?.temas.get(t) ?? null })),
      juego: f.juego,
    })),
  }
}

export type Metricas = ReturnType<typeof calcular>
/** Lo que llega al navegador: sin la matriz individual de puntajes. */
export type MetricasPanel = Omit<Metricas, 'exportacion'>
