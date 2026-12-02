'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { toast } from 'sonner'
import { Loader2, CheckCircle2, Info, Lock } from 'lucide-react'

interface Pregunta {
  id: string
  instrumento_id: string
  texto: string
  tipo: string
  opciones: { id: string; texto: string }[]
}

export default function PostTestPage() {
  const [preguntas, setPreguntas] = useState<Pregunta[]>([])
  const [respuestas, setRespuestas] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [completado, setCompletado] = useState(false)
  const [bloqueado, setBloqueado] = useState(false)
  const [preguntaFaltanteId, setPreguntaFaltanteId] = useState<string | null>(null)
  
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const verificarYCargar = async () => {
      try {
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) { router.push('/login'); return }

        // 1. CANDADO DINÁMICO: Buscar el ÚLTIMO escenario de la BD (sin importar el número)
        const { data: participante } = await supabase.from('participantes').select('id').eq('user_id', user.id).maybeSingle()
        if (!participante) throw new Error('Perfil no encontrado')

        const { data: ultimoEscenario } = await supabase.from('escenarios').select('id, orden').order('orden', { ascending: false }).limit(1).maybeSingle()
        if (!ultimoEscenario) throw new Error('No hay escenarios configurados en la base de datos')

        const { data: sesionFinal } = await supabase.from('sesiones_juego')
          .select('id')
          .eq('participante_id', participante.id)
          .eq('escenario_id', ultimoEscenario.id)
          .eq('estado', 'completada')
          .limit(1)

        const { data: instPre } = await supabase.from('instrumentos').select('id').eq('tipo', 'pre')
        const { data: preHecho } = await supabase.from('intentos_test').select('id')
          .eq('participante_id', participante.id)
          .in('instrumento_id', (instPre ?? []).map((i) => i.id))
          .not('completado_at', 'is', null)
          .limit(1)

        if (!sesionFinal?.length || !preHecho?.length) {
          setBloqueado(true)
          setLoading(false)
          return
        }

        // 2. CARGAR EL POST-TEST
        const { data: instrumento } = await supabase.from('instrumentos').select('id').eq('tipo', 'post').maybeSingle()
        if (!instrumento) throw new Error('No se encontró el Post-test configurado.')

        // Ya lo hizo: no permitir que un segundo envío sobrescriba las respuestas.
        const { data: intentoPrevio, error: errPrevio } = await supabase
          .from('intentos_test').select('id')
          .eq('participante_id', participante.id)
          .eq('instrumento_id', instrumento.id)
          .not('completado_at', 'is', null)
          .maybeSingle()
        if (errPrevio) throw errPrevio
        if (intentoPrevio) {
          setCompletado(true)
          return
        }

        const { data: preguntasData } = await supabase
          .from('preguntas').select('id, instrumento_id, texto, tipo').eq('instrumento_id', instrumento.id).eq('activo', true).order('created_at', { ascending: true })

        if (!preguntasData || preguntasData.length === 0) throw new Error('No hay preguntas de Post-test.')

        const { data: opcionesData } = await supabase
          .from('opciones_respuesta').select('id, pregunta_id, texto').in('pregunta_id', preguntasData.map(p => p.id)).eq('activo', true)

        const testCompleto = preguntasData.map(p => ({ ...p, opciones: opcionesData?.filter(o => o.pregunta_id === p.id) || [] }))
        setPreguntas(testCompleto)
      } catch (error: any) {
        toast.error('Error', { description: error.message })
      } finally {
        setLoading(false)
      }
    }
    verificarYCargar()
  }, [router, supabase])

  const handleEnviar = async () => {
    // Validar si falta alguna pregunta y hacer scroll
    const faltante = preguntas.find(p => !respuestas[p.id])
    if (faltante) {
      toast.error('Faltan preguntas por responder', { description: 'Por favor, completa todas las preguntas.' })
      setPreguntaFaltanteId(faltante.id)
      const element = document.getElementById(`pregunta-${faltante.id}`)
      if (element) element.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }

    setEnviando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const { data: participante } = await supabase.from('participantes').select('id').eq('user_id', user?.id).maybeSingle()
      if (!participante) throw new Error('Participante no encontrado')

      const instrumentoId = preguntas[0].instrumento_id
      
      const { data: intento, error: errIntento } = await supabase
        .from('intentos_test')
        .upsert({ participante_id: participante.id, instrumento_id: instrumentoId, completado_at: new Date().toISOString() }, { onConflict: 'participante_id,instrumento_id' })
        .select().single()

      if (errIntento) throw errIntento

      await supabase.from('respuestas_test').delete().eq('intento_id', intento.id)
      const respuestasInsert = Object.entries(respuestas).map(([pregunta_id, opcion_id]) => ({ intento_id: intento.id, pregunta_id, opcion_id }))
      await supabase.from('respuestas_test').insert(respuestasInsert)

      setCompletado(true)
    } catch (error: any) {
      toast.error('Error al enviar', { description: error.message })
    } finally {
      setEnviando(false)
    }
  }

  const handleRespuesta = (preguntaId: string, opcionId: string) => {
    setRespuestas(prev => ({ ...prev, [preguntaId]: opcionId }))
    if (preguntaFaltanteId === preguntaId) setPreguntaFaltanteId(null)
  }

  const respondidas = Object.keys(respuestas).length
  const progreso = preguntas.length > 0 ? (respondidas / preguntas.length) * 100 : 0

  if (loading) return <div className="min-h-screen bg-binary-pattern flex items-center justify-center"><Loader2 className="h-12 w-12 animate-spin text-[var(--color-blue-royal)]" /></div>

  // PANTALLA DE BLOQUEO (Si no ha terminado los casos)
  if (bloqueado) {
    return (
      <div className="min-h-screen bg-binary-pattern flex items-center justify-center p-4">
        <Card className="w-full max-w-lg border-0 shadow-2xl shadow-blue-900/10 bg-white text-center py-10 rounded-3xl">
          <CardHeader>
            <div className="mx-auto h-20 w-20 rounded-full bg-red-50 flex items-center justify-center mb-4">
              <Lock className="h-10 w-10 text-red-500" />
            </div>
            <CardTitle className="text-3xl font-display font-bold text-[var(--color-blue-dark)]">Aún no está disponible</CardTitle>
            <CardDescription className="text-slate-500 text-lg mt-2 px-4">
              Debes responder el cuestionario inicial y completar todos los casos en Telegram antes de la evaluación final.
            </CardDescription>
            <Link href="/inicio" className="mt-4 inline-block font-semibold text-[var(--color-blue-royal)] underline">
              Ver mi progreso
            </Link>
          </CardHeader>
        </Card>
      </div>
    )
  }

  // PANTALLA DE COMPLETADO
  if (completado) {
    return (
      <div className="min-h-screen bg-binary-pattern flex items-center justify-center p-4 py-12">
        <Card className="w-full max-w-lg border-0 shadow-2xl shadow-blue-900/10 bg-white text-center py-10 rounded-3xl">
          <CardHeader className="flex flex-col items-center">
            <div className="mx-auto h-24 w-24 rounded-full bg-[var(--color-blue-soft)] flex items-center justify-center mb-4">
              <CheckCircle2 className="h-12 w-12 text-[var(--color-blue-royal)]" />
            </div>
            <CardTitle className="text-3xl font-display font-bold text-gradient-primary">
              ¡Muchas gracias!
            </CardTitle>
            <CardDescription className="text-slate-500 text-lg mt-2 px-4">
              Has completado todo el proyecto CiberHéroe. Tus respuestas han sido registradas exitosamente.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  // PANTALLA DEL TEST
  return (
    <div className="min-h-screen bg-binary-pattern p-4 md:p-8">
      <div className="max-w-3xl mx-auto">
        
        {/* Header */}
        <div className="mb-10 text-center md:text-left flex flex-col md:flex-row items-center gap-6">
          <img 
            src="/CiberHero.png" 
            alt="Logo CiberHéroe" 
            className="h-20 w-auto object-contain drop-shadow-md"
          />
          <div>
            <h1 className="text-3xl md:text-4xl font-display font-bold text-[var(--color-blue-dark)]">
              Evaluación Final
            </h1>
            <p className="text-slate-500 mt-2 font-medium">Cuestionario de evaluación de cierre</p>
          </div>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 flex gap-4 text-blue-900 shadow-sm mb-8">
          <Info className="h-6 w-6 flex-shrink-0 text-[var(--color-blue-royal)] mt-0.5" />
          <p className="text-sm leading-relaxed font-medium">
            ¡Has llegado al final de tu entrenamiento! Al igual que al principio, <strong>esto no es un examen</strong>. 
            Responde con sinceridad sobre cómo te comportas ahora en tu día a día.
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 mb-8">
          <div className="flex justify-between text-sm font-bold text-slate-600 mb-3">
            <span>Progreso de respuestas</span>
            <span className="text-[var(--color-blue-royal)]">{respondidas} de {preguntas.length}</span>
          </div>
          <Progress value={progreso} className="h-3 bg-slate-100" />
        </div>

        <div className="space-y-6">
          {preguntas.map((pregunta, index) => {
            const isFaltante = preguntaFaltanteId === pregunta.id
            
            return (
              <Card 
                key={pregunta.id} 
                id={`pregunta-${pregunta.id}`}
                className={`bg-white border-2 shadow-lg shadow-blue-900/5 rounded-2xl overflow-hidden transition-all duration-300 ${
                  isFaltante ? 'border-red-400 shadow-red-100' : 'border-transparent'
                }`}
              >
                <CardHeader className={`border-b pb-4 ${isFaltante ? 'bg-red-50' : 'bg-slate-50/50 border-slate-100'}`}>
                  <CardTitle className="text-lg text-slate-800 font-medium leading-relaxed font-sans">
                    <span className={`inline-flex items-center justify-center h-8 w-8 rounded-full font-bold mr-3 ${
                      isFaltante ? 'bg-red-100 text-red-600' : 'bg-[var(--color-blue-soft)] text-[var(--color-blue-royal)]'
                    }`}>
                      {index + 1}
                    </span>
                    {pregunta.texto}
                    {isFaltante && <span className="text-red-500 text-sm ml-2 font-normal">(Falta responder)</span>}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-6">
                  <RadioGroup 
                    onValueChange={(value) => handleRespuesta(pregunta.id, value)}
                    value={respuestas[pregunta.id] || ''}
                    className="space-y-3"
                  >
                    {pregunta.opciones.map((opcion) => (
                      <div 
                        key={opcion.id} 
                        className={`flex items-center space-x-3 p-4 rounded-xl border-2 transition-all cursor-pointer ${
                          respuestas[pregunta.id] === opcion.id 
                            ? 'border-[var(--color-blue-royal)] bg-[var(--color-blue-soft)]/40' 
                            : 'border-slate-100 hover:border-[var(--color-blue-royal)]/30 hover:bg-slate-50'
                        }`}
                      >
                        <RadioGroupItem value={opcion.id} id={opcion.id} className="text-[var(--color-blue-royal)] border-slate-300 w-5 h-5" />
                        <Label htmlFor={opcion.id} className="text-slate-700 cursor-pointer flex-1 py-1 text-base font-medium leading-tight">
                          {opcion.texto}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </CardContent>
              </Card>
            )
          })}
        </div>

        <div className="mt-10 flex justify-end pb-12">
          <Button 
            onClick={handleEnviar} 
            disabled={enviando} 
            className="btn-primary w-full md:w-auto px-10 py-7 text-xl font-bold rounded-full"
          >
            {enviando ? <Loader2 className="mr-2 h-6 w-6 animate-spin" /> : null} 
            Finalizar y Enviar
          </Button>
        </div>
      </div>
    </div>
  )
}