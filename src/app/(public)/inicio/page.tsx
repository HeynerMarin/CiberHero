'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { enlaceTelegram, TELEGRAM_BOT_NAME } from '@/lib/telegram'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { CheckCircle2, Circle, Copy, Loader2, Lock, LogOut, PlayCircle } from 'lucide-react'

type EstadoCaso = 'completado' | 'en_curso' | 'pendiente'

interface Progreso {
  codigo: string
  pre: boolean
  post: boolean
  telegram: boolean
  casos: { orden: number; nombre: string; estado: EstadoCaso }[]
}

const CASOS = 3

export default function InicioPage() {
  const router = useRouter()
  const supabase = createClient()
  const [p, setP] = useState<Progreso | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const cargar = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) { router.replace('/login'); return }

        const { data: part, error: e1 } = await supabase
          .from('participantes').select('id, codigo_participante').eq('user_id', user.id).maybeSingle()
        if (e1) throw e1
        if (!part) throw new Error('No encontramos tu registro de participante. Escríbenos para revisarlo.')

        const [inst, intentos, escenarios, sesiones] = await Promise.all([
          supabase.from('instrumentos').select('id, tipo'),
          supabase.from('intentos_test').select('instrumento_id').eq('participante_id', part.id).not('completado_at', 'is', null),
          supabase.from('escenarios').select('id, orden, nombre').order('orden'),
          supabase.from('sesiones_juego').select('escenario_id, estado').eq('participante_id', part.id),
        ])
        for (const r of [inst, intentos, escenarios, sesiones]) if (r.error) throw r.error

        const tipo = new Map((inst.data ?? []).map((i) => [i.id, i.tipo]))
        const hechos = new Set((intentos.data ?? []).map((i) => tipo.get(i.instrumento_id)))
        const ses = sesiones.data ?? []
        const casos = (escenarios.data ?? []).filter((e) => Number(e.orden) <= CASOS).map((e) => {
          const delCaso = ses.filter((s) => s.escenario_id === e.id)
          const estado: EstadoCaso = delCaso.some((s) => s.estado === 'completada') ? 'completado'
            : delCaso.some((s) => s.estado === 'en_curso') ? 'en_curso' : 'pendiente'
          return { orden: Number(e.orden), nombre: e.nombre, estado }
        })

        setP({
          codigo: part.codigo_participante,
          pre: hechos.has('pre'),
          post: hechos.has('post'),
          telegram: ses.length > 0, // la primera partida se crea al vincular el bot con /start
          casos,
        })
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo cargar tu progreso.')
      }
    }
    cargar()
  }, [router, supabase])

  const salir = async () => {
    await supabase.auth.signOut()
    router.replace('/login')
  }

  if (error) {
    return <Marco><p className="text-slate-700">{error}</p></Marco>
  }
  if (!p) {
    return (
      <div className="min-h-screen bg-binary-pattern flex items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-[var(--color-blue-royal)]" />
      </div>
    )
  }

  const casosHechos = p.casos.filter((c) => c.estado === 'completado').length
  const casosListos = p.casos.length >= CASOS && casosHechos >= CASOS
  const enCurso = p.casos.find((c) => c.estado === 'en_curso')
  const comando = `/start ${p.codigo}`

  return (
    <div className="min-h-screen bg-binary-pattern p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-5">
        <header className="flex items-center justify-between gap-4 bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <div className="flex items-center gap-4">
            <img src="/CiberHero.png" alt="Logo CiberHéroe" className="h-12 w-auto object-contain" />
            <div>
              <h1 className="text-xl md:text-2xl font-display font-bold text-[var(--color-blue-dark)]">Tu entrenamiento</h1>
              <p className="text-sm text-slate-500">Código de participante: <strong className="font-mono whitespace-nowrap">{p.codigo}</strong></p>
            </div>
          </div>
          <Button variant="outline" onClick={salir} className="rounded-full">
            <LogOut className="h-4 w-4 md:mr-2" /><span className="hidden md:inline">Salir</span>
          </Button>
        </header>

        <Paso n={1} titulo="Cuestionario inicial" estado={p.pre ? 'hecho' : 'activo'}>
          {p.pre ? <p className="text-slate-600">Ya lo respondiste. ¡Gracias!</p> : (
            <>
              <p className="text-slate-600 mb-4">Empieza respondiendo unas preguntas sobre tus hábitos digitales. Toma pocos minutos.</p>
              <Link href="/test"><Button className="btn-primary h-12 px-6">Responder el cuestionario</Button></Link>
            </>
          )}
        </Paso>

        <Paso n={2} titulo="Conecta Telegram" estado={!p.pre ? 'bloqueado' : p.telegram ? 'hecho' : 'activo'}
          bloqueo="Disponible cuando respondas el cuestionario inicial.">
          {p.telegram ? (
            <p className="text-slate-600">Tu cuenta ya está conectada con el bot.</p>
          ) : (
            <>
              <p className="text-slate-600 mb-4">
                Pulsa el botón y, cuando se abra Telegram, toca <strong>Iniciar</strong>. El bot te enviará tu primer caso.
              </p>
              <a href={enlaceTelegram(p.codigo)} target="_blank" rel="noopener noreferrer">
                <Button className="btn-primary h-12 px-6"><PlayCircle className="mr-2 h-5 w-5" /> Abrir el bot en Telegram</Button>
              </a>
              <div className="mt-5 rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-600">
                <p className="mb-2">¿No se abrió? Busca <strong>@{TELEGRAM_BOT_NAME}</strong> en Telegram y envía exactamente:</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 font-mono text-base text-slate-900 bg-white border border-slate-200 rounded-lg px-3 py-2 select-all">{comando}</code>
                  <Button variant="outline" aria-label="Copiar comando"
                    onClick={() => navigator.clipboard.writeText(comando).then(() => toast.success('Comando copiado'))}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </Paso>

        <Paso n={3} titulo={`Casos en Telegram (${casosHechos} de ${CASOS})`}
          estado={!p.telegram ? 'bloqueado' : casosListos ? 'hecho' : 'activo'}
          bloqueo="Disponible cuando conectes Telegram.">
          <ul className="space-y-2 mb-4">
            {p.casos.map((c) => (
              <li key={c.orden} className="flex items-center gap-3 text-slate-700">
                {c.estado === 'completado'
                  ? <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" aria-label="Completado" />
                  : c.estado === 'en_curso'
                    ? <PlayCircle className="h-5 w-5 text-[var(--color-blue-royal)] shrink-0" aria-label="En curso" />
                    : <Circle className="h-5 w-5 text-slate-300 shrink-0" aria-label="Pendiente" />}
                <span>Caso {c.orden}: {c.nombre}</span>
                <span className="ml-auto text-sm text-slate-500 whitespace-nowrap">
                  {c.estado === 'completado' ? 'Completado' : c.estado === 'en_curso' ? 'En curso' : 'Pendiente'}
                </span>
              </li>
            ))}
          </ul>
          {!casosListos && (
            <>
              <p className="text-sm text-slate-500 mb-4">
                Recibes un caso por día. El siguiente llega a las 8:00 a. m. del día después de terminar el anterior.
              </p>
              {enCurso && (
                <a href={enlaceTelegram(p.codigo)} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" className="h-11 px-5">Continuar el caso {enCurso.orden} en Telegram</Button>
                </a>
              )}
            </>
          )}
        </Paso>

        <Paso n={4} titulo="Cuestionario final" estado={p.post ? 'hecho' : casosListos && p.pre ? 'activo' : 'bloqueado'}
          bloqueo={`Disponible cuando completes los ${CASOS} casos.`}>
          {p.post ? (
            <p className="text-slate-600">¡Terminaste CiberHéroe! Gracias por participar.</p>
          ) : (
            <>
              <p className="text-slate-600 mb-4">Último paso: responde el cuestionario final para cerrar tu entrenamiento.</p>
              <Link href="/post-test"><Button className="btn-primary h-12 px-6">Responder el cuestionario final</Button></Link>
            </>
          )}
        </Paso>
      </div>
    </div>
  )
}

function Paso({ n, titulo, estado, bloqueo, children }: {
  n: number; titulo: string; estado: 'hecho' | 'activo' | 'bloqueado'; bloqueo?: string; children: React.ReactNode
}) {
  return (
    <section className={`bg-white rounded-2xl shadow-sm border p-6 ${estado === 'activo' ? 'border-[var(--color-blue-royal)] border-2' : 'border-slate-100'}`}>
      <div className="flex items-center gap-3 mb-3">
        <span className={`h-9 w-9 rounded-full flex items-center justify-center font-bold shrink-0 ${
          estado === 'hecho' ? 'bg-green-100 text-green-700' : estado === 'activo' ? 'bg-[var(--color-blue-royal)] text-white' : 'bg-slate-100 text-slate-400'}`}>
          {estado === 'hecho' ? <CheckCircle2 className="h-5 w-5" aria-label="Hecho" /> : estado === 'bloqueado' ? <Lock className="h-4 w-4" aria-label="Bloqueado" /> : n}
        </span>
        <h2 className={`text-lg font-display font-bold ${estado === 'bloqueado' ? 'text-slate-400' : 'text-slate-900'}`}>{titulo}</h2>
      </div>
      {estado === 'bloqueado' ? <p className="text-sm text-slate-400">{bloqueo}</p> : children}
    </section>
  )
}

function Marco({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-binary-pattern flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 max-w-lg space-y-4">
        {children}
        <Link href="/login" className="text-[var(--color-blue-royal)] font-semibold underline">Volver al inicio de sesión</Link>
      </div>
    </div>
  )
}
