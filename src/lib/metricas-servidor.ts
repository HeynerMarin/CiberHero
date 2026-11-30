import { clienteServicio, leerTodo } from '@/lib/admin-servidor'
import { calcular, type DatosCrudos } from '@/lib/metricas'

/** Lee lo mínimo necesario (sin nombres, correos ni teléfonos) y calcula los indicadores. */
export async function cargarMetricas() {
  const s = clienteServicio()

  const tabla = async <K extends keyof DatosCrudos>(
    clave: K, nombre: string, columnas: string, orden: string[],
    filtro?: { columna: string; valor: string }
  ): Promise<[K, DatosCrudos[K]]> => {
    try {
      const filas = await leerTodo<DatosCrudos[K][number]>((a, b) => {
        let q = s.from(nombre).select(columnas)
        if (filtro) q = q.eq(filtro.columna, filtro.valor)
        for (const c of orden) q = q.order(c)
        return q.range(a, b)
      })
      return [clave, filas as DatosCrudos[K]]
    } catch (e) {
      throw new Error(`No se pudo leer ${nombre}: ${e instanceof Error ? e.message : e}`)
    }
  }

  const entradas = await Promise.all([
    tabla('participantes', 'participantes', 'id, user_id, codigo_participante', ['id']),
    tabla('perfiles', 'perfiles', 'id, rol', ['id']),
    tabla('contactos', 'mapeo_contacto', 'participante_id', ['participante_id']),
    tabla('instrumentos', 'instrumentos', 'id, tipo', ['id']),
    tabla('intentos', 'intentos_test', 'id, participante_id, instrumento_id, completado_at', ['id']),
    tabla('respuestas', 'respuestas_test', 'intento_id, pregunta_id, opcion_id', ['intento_id', 'pregunta_id']),
    tabla('preguntas', 'preguntas', 'id, instrumento_id, tema, tipo', ['id']),
    tabla('opciones', 'opciones_respuesta', 'id, pregunta_id, texto, nivel_conocimiento, puntaje, activo', ['id']),
    tabla('escenarios', 'escenarios', 'id, nombre, orden', ['id']),
    tabla('pasos', 'pasos_escenario', 'id, escenario_id, orden', ['id']),
    tabla('opcionesDecision', 'opciones_decision', 'id, paso_id, texto_opcion, nivel_conocimiento, puntaje', ['id']),
    tabla('sesiones', 'sesiones_juego', 'id, participante_id, escenario_id, estado, paso_actual_id, ultima_actividad_at', ['id']),
    tabla('decisiones', 'decisiones_jugador', '*', ['sesion_id', 'paso_id', 'opcion_id']),
    tabla('recordatorios', 'mensajes_programados', 'participante_id, enviado_at', ['id'],
      { columna: 'tipo', valor: 'recordatorio' }),
  ])

  const datos = Object.fromEntries(entradas) as unknown as DatosCrudos
  const excluidos = (process.env.METRICAS_EXCLUIR ?? '').split(',').map((c) => c.trim()).filter(Boolean)
  return calcular(datos, Date.now(), excluidos)
}
