'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { toast } from 'sonner'
import { Shield, Loader2, CheckCircle2, Info } from 'lucide-react'

const TELEGRAM_BOT_NAME = 'CiberHeroeESEIT_bot' 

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

  // 3. Enviar respuestas
  const handleEnviar = async () => {
    if (Object.keys(respuestas).length !== preguntas.length) {
      toast.error('Por favor, responde todas las preguntas antes de enviar.')
      return
    }

    setEnviando(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      
      // AQUI ESTABA EL ERROR: Cambiamos .single() por .maybeSingle() y capturamos el error
      const { data: participante, error: errP } = await supabase
        .from('participantes')
        .select('id')
        .eq('user_id', user?.id)
        .maybeSingle()

      if (errP) throw new Error('Error de base de datos: ' + errP.message)
      if (!participante) throw new Error('No se encontró tu perfil de participante. Revisa la base de datos.')

      // Agrupar por instrumento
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

      // Guardar en BD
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

  const respondidas = Object.keys(respuestas).length
  const progreso = preguntas.length > 0 ? (respondidas / preguntas.length) * 100 : 0

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-emerald-400" />
      </div>
    )
  }

  // ==========================================
  // PANTALLA DE COMPLETADO
  // ==========================================
  if (completado) {
    const linkTelegram = `https://t.me/${TELEGRAM_BOT_NAME}?start=${codigoParticipante || ''}`
    
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <Card className="w-full max-w-lg border-slate-700 bg-slate-800/50 text-center py-10">
          <CardHeader>
            <div className="mx-auto h-20 w-20 rounded-full bg-emerald-500/10 flex items-center justify-center mb-4">
              <CheckCircle2 className="h-10 w-10 text-emerald-400" />
            </div>
            <CardTitle className="text-2xl text-white">¡Cuestionario Completado!</CardTitle>
            <CardDescription className="text-slate-400 mt-2">
              Gracias por tu honestidad. Tus hábitos digitales han sido registrados.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-white mb-4">
              Prepárate. Haz clic en el botón de abajo para ir a Telegram y comenzar tu primer desafío.
            </p>
            
            {codigoParticipante ? (
              <a href={linkTelegram} target="_blank" rel="noopener noreferrer">
                <Button className="bg-[#229ED9] hover:bg-[#1E8BC0] text-white font-bold py-6 px-8 text-lg w-full">
                  <svg className="w-6 h-6 mr-2" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
                  </svg>
                  Ir a Telegram
                </Button>
              </a>
            ) : (
              <div className="flex flex-col items-center gap-2 py-4">
                <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                <span className="text-sm text-slate-400">Generando enlace de Telegram...</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  // ==========================================
  // PANTALLA DEL TEST
  // ==========================================
  return (
    <div className="min-h-screen bg-slate-900 p-4 md:p-8">
      <div className="max-w-3xl mx-auto">
        
        <div className="mb-8 space-y-4">
          <div className="flex items-center gap-3">
            <Shield className="h-8 w-8 text-emerald-400" />
            <h1 className="text-3xl font-bold text-white">Tus Hábitos Digitales</h1>
          </div>
          
          <div className="bg-blue-900/20 border border-blue-700/50 rounded-lg p-4 flex gap-3 text-blue-200">
            <Info className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <p className="text-sm leading-relaxed">
              <strong>Este no es un examen.</strong> No hay respuestas correctas ni incorrectas, y no afectará tus notas. 
              Queremos conocer cómo usas realmente la tecnología en tu día a día. 
              Por favor, responde con total sinceridad basándote en <strong>lo que haces habitualmente</strong> y no en lo que crees que deberías hacer. 
              Tu honestidad nos ayudará a crear un entrenamiento realmente útil para ti.
            </p>
          </div>

          <div className="pt-4 space-y-2">
            <div className="flex justify-between text-sm text-slate-400">
              <span>Progreso de respuestas</span>
              <span>{respondidas} de {preguntas.length}</span>
            </div>
            <Progress value={progreso} className="h-2 bg-slate-800" />
          </div>
        </div>

        <div className="space-y-6">
          {preguntas.map((pregunta, index) => (
            <Card key={pregunta.id} className="bg-slate-800/50 border-slate-700">
              <CardHeader>
                <CardTitle className="text-lg text-white font-medium leading-relaxed">
                  <span className="text-emerald-400 mr-2">{index + 1}.</span>
                  {pregunta.texto}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <RadioGroup 
                  onValueChange={(value) => setRespuestas(prev => ({ ...prev, [pregunta.id]: value }))}
                  value={respuestas[pregunta.id] || ''}
                  className="space-y-2"
                >
                  {pregunta.opciones.map((opcion) => (
                    <div key={opcion.id} className="flex items-center space-x-3 bg-slate-900/50 p-3 rounded-lg border border-slate-700 hover:border-emerald-500/50 transition-colors">
                      <RadioGroupItem value={opcion.id} id={opcion.id} className="text-emerald-400 border-slate-500" />
                      <Label htmlFor={opcion.id} className="text-slate-300 cursor-pointer flex-1 py-1 text-base">
                        {opcion.texto}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="mt-8 flex justify-end pb-12">
          <Button 
            onClick={handleEnviar} 
            disabled={enviando || respondidas !== preguntas.length}
            className="bg-emerald-600 hover:bg-emerald-700 w-full md:w-auto px-8 py-6 text-lg"
          >
            {enviando ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : null}
            Enviar mis respuestas
          </Button>
        </div>
      </div>
    </div>
  )
}