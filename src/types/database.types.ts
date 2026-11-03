export type Tema = 'phishing' | 'ing_social' | 'credenciales' | 'malware'
export type TipoPregunta = 'teorica' | 'caso' | 'nps'
export type NivelConocimiento = 'correcta' | 'parcial' | 'incorrecta' | 'desconocimiento'

export interface Instrumento {
  id: string
  tipo: 'pre' | 'post'
  forma: 'A' | 'B'
  descripcion: string
}

export interface OpcionRespuesta {
  id?: string
  pregunta_id?: string
  texto: string
  nivel_conocimiento: NivelConocimiento
  puntaje: number
  activo?: boolean
}

export interface Pregunta {
  id: string
  instrumento_id: string
  tema: Tema
  tipo: TipoPregunta
  par_equivalente_id: string | null
  texto: string
  activo: boolean
  opciones_respuesta: OpcionRespuesta[]
}

export interface Escenario {
  id: string
  nombre: string
  tema: Tema
  orden: number
  activo: boolean
}

export interface PasoEscenario {
  id: string
  escenario_id: string
  orden: number
  texto_narrativo: string
  es_final: boolean
  activo: boolean
}

export interface OpcionDecision {
  id: string
  paso_id: string
  texto_opcion: string
  nivel_conocimiento: NivelConocimiento
  puntaje: number
  siguiente_paso_id: string | null
  retroalimentacion: string
  activo?: boolean
}