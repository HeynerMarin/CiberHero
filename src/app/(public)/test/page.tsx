'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { enlaceTelegram, TELEGRAM_BOT_NAME } from '@/lib/telegram'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { toast } from 'sonner'
import { Loader2, CheckCircle2, Info } from 'lucide-react'


interface Pregunta {
  id: string
  instrumento_id: string
  texto: string
  tipo: string
  opciones: { id: string; texto: string }[]
}

export default function TestPage() {
  const [preguntas, setPreguntas] = useState<Pregunta[]>([])
  const [respuestas, setRespuestas] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [completado, setCompletado] = useState(false)
  const [codigoParticipante, setCodigoParticipante] = useState<string | null>(null)
  // Estado para saber qué pregunta falta y resaltarla
  const [preguntaFaltanteId, setPreguntaFaltanteId] = useState<string | null>(null)
  
  const router = useRouter()
  const supabase = createClient()

  // 1. Cargar el test
  useEffect(() => {
    const cargarTest = async () => {
      try {
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
          router.push('/login')
          return
        }

        const { data: instrumentos, error: errInst } = await supabase
          .from('instrumentos')
          .select('id')
          .eq('tipo', 'pre')

        if (errInst || !instrumentos || instrumentos.length === 0) {
          throw new Error('No se encontró un Pre-test configurado.')
        }

        const instIds = instrumentos.map(i => i.id)

        // El login siempre llega aquí. Si ya hizo el pre-test NO se le vuelve a mostrar:
        // reenviarlo sobrescribiría sus respuestas originales.
        const { data: participante, error: errPart } = await supabase
          .from('participantes').select('id').eq('user_id', user.id).maybeSingle()
        if (errPart) throw errPart

        if (participante) {
          const { data: intentos, error: errInt } = await supabase
            .from('intentos_test')
            .select('instrumento_id')
            .eq('participante_id', participante.id)
            .in('instrumento_id', instIds)
            .not('completado_at', 'is', null)
          if (errInt) throw errInt

          const hechos = new Set(intentos?.map(i => i.instrumento_id))
          if (instIds.every(id => hechos.has(id))) {
            const { data: ultimo, error: errUlt } = await supabase
              .from('escenarios').select('id').order('orden', { ascending: false }).limit(1).maybeSingle()
            if (errUlt) throw errUlt

            if (ultimo) {
              const { data: finales, error: errFin } = await supabase
                .from('sesiones_juego').select('id')
                .eq('participante_id', participante.id)
                .eq('escenario_id', ultimo.id)
                .eq('estado', 'completada')
                .limit(1)
              if (errFin) throw errFin
              if (finales?.length) {
                router.replace('/inicio')
                return
              }
            }
            router.replace('/inicio') // su panel muestra el código, Telegram y el post-test
            return
          }
        }

        const { data: preguntasData, error: errPreg } = await supabase
          .from('preguntas')
          .select('id, instrumento_id, texto, tipo')
          .in('instrumento_id', instIds)
          .eq('activo', true)
          .order('created_at', { ascending: true })

        if (errPreg) throw errPreg
        if (!preguntasData || preguntasData.length === 0) throw new Error('Aún no hay preguntas creadas.')

        const { data: opcionesData, error: errOpc } = await supabase
          .from('opciones_respuesta')
          .select('id, pregunta_id, texto')
          .in('pregunta_id', preguntasData.map(p => p.id))
          .eq('activo', true)

        if (errOpc) throw errOpc

        const testCompleto = preguntasData.map(p => ({
          ...p,
          opciones: opcionesData.filter(o => o.pregunta_id === p.id)
        }))

        setPreguntas(testCompleto)
      } catch (error: any) {
        toast.error('Error al cargar el test', { description: error.message })
      } finally {
        setLoading(false)
      }
    }

    cargarTest()
  }, [router, supabase])

  // 2. Si se completa el test, buscar el código del participante
  useEffect(() => {
    if (completado) {
      const fetchCodigo = async () => {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const { data } = await supabase
            .from('participantes')
            .select('codigo_participante')
            .eq('user_id', user.id)
            .maybeSingle()
          
          if (data) {
            setCodigoParticipante(data.codigo_participante)
          }
        }
      }
      fetchCodigo()
    }
  }, [completado, supabase])

  // 3. Enviar respuestas (Con validación de scroll)
  const handleEnviar = async () => {
    // Validar si falta alguna pregunta
    const faltante = preguntas.find(p => !respuestas[p.id])
    
    if (faltante) {
      toast.error('Faltan preguntas por responder', { 
        description: 'Por favor, completa todas las preguntas antes de enviar.' 
      })
      setPreguntaFaltanteId(faltante.id)
      
      // Hacer scroll suave hasta la pregunta faltante
      const element = document.getElementById(`pregunta-${faltante.id}`)
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
      return
    }

    setEnviando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      
      const { data: participante, error: errP } = await supabase
        .from('participantes')
        .select('id')
        .eq('user_id', user?.id)
        .maybeSingle()

      if (errP) throw new Error('Error de base de datos: ' + errP.message)
      if (!participante) throw new Error('No se encontró tu perfil de participante. Revisa la base de datos.')

      const respuestasPorInst: Record<string, { pregunta_id: string, opcion_id: string }[]> = {}
      
      Object.entries(respuestas).forEach(([pregunta_id, opcion_id]) => {
        const pregunta = preguntas.find(p => p.id === pregunta_id)
        if (pregunta) {
          if (!respuestasPorInst[pregunta.instrumento_id]) {
            respuestasPorInst[pregunta.instrumento_id] = []
          }
          respuestasPorInst[pregunta.instrumento_id].push({ pregunta_id, opcion_id })
        }
      })

      for (const [instId, respList] of Object.entries(respuestasPorInst)) {
        const { data: intento, error: errIntento } = await supabase
          .from('intentos_test')
          .upsert({
            participante_id: participante.id,
            instrumento_id: instId,
            completado_at: new Date().toISOString()
          }, { onConflict: 'participante_id,instrumento_id' })
          .select()
          .single()

        if (errIntento) throw errIntento

        await supabase.from('respuestas_test').delete().eq('intento_id', intento.id)

        const respuestasInsert = respList.map(r => ({ intento_id: intento.id, ...r }))
        const { error: errResp } = await supabase.from('respuestas_test').insert(respuestasInsert)
        if (errResp) throw errResp
      }

      setCompletado(true)
    } catch (error: any) {
      console.error(error)
      toast.error('Error al enviar respuestas', { description: error.message })
    } finally {
      setEnviando(false)
    }
  }

  // Limpiar el estado de error cuando el usuario responde la pregunta faltante
  const handleRespuesta = (preguntaId: string, opcionId: string) => {
    setRespuestas(prev => ({ ...prev, [preguntaId]: opcionId }))
    if (preguntaFaltanteId === preguntaId) {
      setPreguntaFaltanteId(null)
    }
  }

  const respondidas = Object.keys(respuestas).length
  const progreso = preguntas.length > 0 ? (respondidas / preguntas.length) * 100 : 0

  if (loading) {
    return (
      <div className="min-h-screen bg-binary-pattern flex items-center justify-center">
        <Loader2 className="h-12 w-12 animate-spin text-[var(--color-blue-royal)]" />
      </div>
    )
  }

  // ==========================================
  // PANTALLA DE COMPLETADO
  // ==========================================
  if (completado) {
    const linkTelegram = enlaceTelegram(codigoParticipante || '')
    const comandoManual = `/start ${codigoParticipante || ''}`
    
    return (
      <div className="min-h-screen bg-binary-pattern flex items-center justify-center p-4 py-12">
        <Card className="w-full max-w-lg border-0 shadow-2xl shadow-blue-900/10 bg-white text-center py-10 rounded-3xl">
          <CardHeader className="flex flex-col items-center">
            <div className="mx-auto h-24 w-24 rounded-full bg-[var(--color-blue-soft)] flex items-center justify-center mb-4">
              <CheckCircle2 className="h-12 w-12 text-[var(--color-blue-royal)]" />
            </div>
            <CardTitle className="text-3xl font-display font-bold text-gradient-primary">
              ¡Cuestionario Completado!
            </CardTitle>
            <CardDescription className="text-slate-500 text-lg mt-2 px-4">
              Gracias por tu honestidad. Tus hábitos digitales han sido registrados.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 px-8">
            <p className="text-slate-700 font-medium">
              Para comenzar tu entrenamiento, abre Telegram y envía el siguiente comando al bot:
            </p>
            
            {codigoParticipante ? (
              <>
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-left shadow-inner">
                  <p className="text-sm font-semibold text-slate-500 mb-1">Tu código de participante:</p>
                  <p className="text-2xl font-mono text-[var(--color-blue-royal)] font-bold mb-4">{codigoParticipante}</p>
                  <p className="text-sm font-semibold text-slate-500 mb-1">Comando a enviar:</p>
                  <code className="text-lg font-mono text-slate-800 bg-white border border-slate-200 px-4 py-2 rounded-lg block shadow-sm select-all">
                    {comandoManual}
                  </code>
                </div>
                
                <div className="flex flex-col gap-3 mt-4">
                  <a href={linkTelegram} target="_blank" rel="noopener noreferrer">
                    <Button className="btn-primary w-full h-14 text-lg flex items-center justify-center">
                      <svg className="w-6 h-6 mr-2" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
                      </svg>
                      Abrir Telegram
                    </Button>
                  </a>
                  <p className="text-xs text-slate-400">
                    Si el botón no abre el chat, busca manualmente <strong>@{TELEGRAM_BOT_NAME}</strong> en Telegram y envía el comando de arriba.
                  </p>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 py-4">
                <Loader2 className="h-8 w-8 animate-spin text-[var(--color-blue-royal)]" />
                <span className="text-sm text-slate-500">Generando tu código...</span>
              </div>
            )}
            <Link href="/inicio" className="block text-sm font-semibold text-[var(--color-blue-royal)] underline">
              Ver mi progreso
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  // ==========================================
  // PANTALLA DEL TEST
  // ==========================================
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
              Tus Hábitos Digitales
            </h1>
            <p className="text-slate-500 mt-2 font-medium">Cuestionario de evaluación inicial</p>
          </div>
        </div>
        
        {/* Info Box */}
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 flex gap-4 text-blue-900 shadow-sm mb-8">
          <Info className="h-6 w-6 flex-shrink-0 text-[var(--color-blue-royal)] mt-0.5" />
          <p className="text-sm leading-relaxed font-medium">
            <strong>Este no es un examen.</strong> No hay respuestas correctas ni incorrectas, y no afectará tus notas. 
            Queremos conocer cómo usas realmente la tecnología en tu día a día. 
            Por favor, responde con total sinceridad basándote en <strong>lo que haces habitualmente</strong> y no en lo que crees que deberías hacer. 
            Tu honestidad nos ayudará a crear un entrenamiento realmente útil para ti.
          </p>
        </div>

        {/* Progress */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 mb-8">
          <div className="flex justify-between text-sm font-bold text-slate-600 mb-3">
            <span>Progreso de respuestas</span>
            <span className="text-[var(--color-blue-royal)]">{respondidas} de {preguntas.length}</span>
          </div>
          <Progress value={progreso} className="h-3 bg-slate-100" />
        </div>

        {/* Questions */}
        <div className="space-y-6">
          {preguntas.map((pregunta, index) => {
            const isFaltante = preguntaFaltanteId === pregunta.id
            
            return (
              <Card 
                key={pregunta.id} 
                id={`pregunta-${pregunta.id}`} // ID para el scroll automático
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

        {/* Submit */}
        <div className="mt-10 flex justify-end pb-12">
          <Button 
            onClick={handleEnviar} 
            disabled={enviando} // <--- AHORA SOLO SE BLOQUEA SI ESTÁ ENVIANDO
            className="btn-primary w-full md:w-auto px-10 py-7 text-xl font-bold rounded-full"
          >
            {enviando ? <Loader2 className="mr-2 h-6 w-6 animate-spin" /> : null}
            Enviar mis respuestas
          </Button>
        </div>
      </div>
    </div>
  )
}