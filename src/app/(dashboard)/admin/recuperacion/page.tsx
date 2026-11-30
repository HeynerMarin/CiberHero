'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { ArrowLeft, Loader2, Mail } from 'lucide-react'

interface Estudiante {
  userId: string
  email: string
  grupo: 'post-test' | 'sin-telegram'
  ultimoIngreso: string | null
  ultimoEnvio: string | null
}

const PAUSA_MS = 1500
const GRUPOS = {
  'post-test': 'Le falta el post-test',
  'sin-telegram': 'No vinculó Telegram',
}

const fecha = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : 'Nunca'

export default function RecuperacionPage() {
  const router = useRouter()
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([])
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set())
  const [resultados, setResultados] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    const cargar = async () => {
      try {
        const res = await fetch('/api/admin/recuperacion')
        const json = await res.json()
        if (!res.ok) throw new Error(json.error)
        setEstudiantes(json.estudiantes)
      } catch (e) {
        toast.error('No se pudo cargar la lista', { description: e instanceof Error ? e.message : undefined })
      } finally {
        setLoading(false)
      }
    }
    cargar()
  }, [])

  const alternar = (id: string) =>
    setSeleccion((prev) => {
      const nueva = new Set(prev)
      if (!nueva.delete(id)) nueva.add(id)
      return nueva
    })

  const enviar = async () => {
    const ids = [...seleccion]
    if (!window.confirm(`Se enviarán hasta ${ids.length} correos de recuperación. ¿Continuar?`)) return

    setEnviando(true)
    for (const userId of ids) {
      try {
        const res = await fetch('/api/admin/recuperacion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId }),
        })
        const json = await res.json()
        setResultados((r) => ({ ...r, [userId]: res.ok ? json.estado : json.error }))
        if (res.ok) {
          setSeleccion((prev) => new Set([...prev].filter((id) => id !== userId)))
        } else if (res.status === 429 || res.status === 403) {
          toast.error('Envío detenido', { description: json.error })
          break // los que faltan siguen seleccionados para reanudar después
        }
      } catch {
        setResultados((r) => ({ ...r, [userId]: 'error de red' }))
      }
      await new Promise((ok) => setTimeout(ok, PAUSA_MS))
    }
    setEnviando(false)
  }

  return (
    <div className="min-h-screen bg-binary-pattern p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <Button variant="outline" onClick={() => router.push('/admin')} disabled={enviando}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Volver al panel
        </Button>

        <Card className="bg-white border-0 shadow-xl">
          <CardHeader>
            <CardTitle className="text-2xl text-slate-800">Correos de recuperación</CardTitle>
            <CardDescription>
              Solo estudiantes que necesitan entrar a la web. Quien recibió uno en las últimas 24 horas se omite.
              No cierres esta página mientras se envían.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <Loader2 className="h-8 w-8 animate-spin text-[var(--color-blue-royal)]" />
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(GRUPOS) as Estudiante['grupo'][]).map((g) => (
                    <Button
                      key={g}
                      variant="outline"
                      disabled={enviando}
                      onClick={() => setSeleccion(new Set(estudiantes.filter((e) => e.grupo === g).map((e) => e.userId)))}
                    >
                      {GRUPOS[g]} ({estudiantes.filter((e) => e.grupo === g).length})
                    </Button>
                  ))}
                  <Button onClick={enviar} disabled={enviando || seleccion.size === 0}>
                    {enviando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                    Enviar a {seleccion.size}
                  </Button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left text-slate-700">
                    <thead>
                      <tr className="border-b">
                        <th className="p-2" />
                        <th className="p-2">Correo</th>
                        <th className="p-2">Grupo</th>
                        <th className="p-2">Último ingreso</th>
                        <th className="p-2">Último correo</th>
                        <th className="p-2">Resultado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {estudiantes.map((e) => (
                        <tr key={e.userId} className="border-b">
                          <td className="p-2">
                            <input
                              type="checkbox"
                              aria-label={`Seleccionar ${e.email}`}
                              checked={seleccion.has(e.userId)}
                              disabled={enviando}
                              onChange={() => alternar(e.userId)}
                            />
                          </td>
                          <td className="p-2">{e.email}</td>
                          <td className="p-2">{GRUPOS[e.grupo]}</td>
                          <td className="p-2">{fecha(e.ultimoIngreso)}</td>
                          <td className="p-2">{fecha(e.ultimoEnvio)}</td>
                          <td className="p-2">{resultados[e.userId] ?? ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
