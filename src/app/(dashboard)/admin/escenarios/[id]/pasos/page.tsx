'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { Plus, Loader2, ArrowLeft, Pencil, Trash2, Flag, GitBranch } from 'lucide-react'
import type { Escenario, PasoEscenario, OpcionDecision, NivelConocimiento } from '@/types/database.types'

const NIVELES: { value: NivelConocimiento; label: string; puntaje: number }[] = [
  { value: 'correcta', label: 'Correcta', puntaje: 1.0 },
  { value: 'parcial', label: 'Parcial', puntaje: 0.5 },
  { value: 'incorrecta', label: 'Incorrecta', puntaje: 0.0 },
  { value: 'desconocimiento', label: 'No lo sé', puntaje: 0.0 },
]

export default function PasosPage() {
  const params = useParams()
  const router = useRouter()
  const escenarioId = params.id as string
  const supabase = createClient()

  const [escenario, setEscenario] = useState<Escenario | null>(null)
  const [pasos, setPasos] = useState<PasoEscenario[]>([])
  const [opciones, setOpciones] = useState<OpcionDecision[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Modal Paso
  const [isPasoModal, setIsPasoModal] = useState(false)
  const [editingPasoId, setEditingPasoId] = useState<string | null>(null)
  const [pasoTexto, setPasoTexto] = useState('')
  const [pasoEsFinal, setPasoEsFinal] = useState(false)
  const [pasoOrden, setPasoOrden] = useState(1)

  // Modal Opción
  const [isOpcionModal, setIsOpcionModal] = useState(false)
  const [opcionPasoId, setOpcionPasoId] = useState<string | null>(null)
  const [editingOpcionId, setEditingOpcionId] = useState<string | null>(null)
  const [opcTexto, setOpcTexto] = useState('')
  const [opcNivel, setOpcNivel] = useState<NivelConocimiento>('correcta')
  const [opcPuntaje, setOpcPuntaje] = useState(1.0)
  const [opcFeedback, setOpcFeedback] = useState('')
  const [opcSiguiente, setOpcSiguiente] = useState<string>('')

  const cargar = async () => {
    setLoading(true)
    try {
      const { data: esc, error: errEsc } = await supabase.from('escenarios').select('*').eq('id', escenarioId).maybeSingle()
      if (errEsc || !esc) { toast.error('Escenario no encontrado'); router.push('/admin/escenarios'); return }
      setEscenario(esc as Escenario)

      const { data: pasosData, error: errP } = await supabase.from('pasos_escenario').select('*').eq('escenario_id', escenarioId).order('orden', { ascending: true })
      if (errP) throw errP
      setPasos((pasosData || []) as PasoEscenario[])

      if (pasosData && pasosData.length > 0) {
        const ids = pasosData.map(p => p.id)
        const { data: opcData, error: errO } = await supabase.from('opciones_decision').select('*').in('paso_id', ids)
        if (errO) throw errO
        setOpciones((opcData || []) as OpcionDecision[])
      } else {
        setOpciones([])
      }
    } catch (e: any) {
      toast.error('Error al cargar', { description: e.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { cargar() }, [escenarioId])

  // ---- PASO ----
  const resetPaso = () => { setEditingPasoId(null); setPasoTexto(''); setPasoEsFinal(false); setPasoOrden(pasos.length + 1) }
  const abrirCrearPaso = () => { resetPaso(); setIsPasoModal(true) }
  const abrirEditarPaso = (p: PasoEscenario) => {
    setEditingPasoId(p.id)
    setPasoTexto(p.texto_narrativo)
    setPasoEsFinal(p.es_final)
    setPasoOrden(p.orden)
    setIsPasoModal(true)
  }

  const guardarPaso = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pasoTexto.trim()) return toast.error('El texto es obligatorio')
    setSaving(true)
    try {
      if (editingPasoId) {
        const { error } = await supabase.from('pasos_escenario').update({ texto_narrativo: pasoTexto, es_final: pasoEsFinal, orden: pasoOrden }).eq('id', editingPasoId)
        if (error) throw error
        toast.success('Paso actualizado')
      } else {
        const { error } = await supabase.from('pasos_escenario').insert({ escenario_id: escenarioId, texto_narrativo: pasoTexto, es_final: pasoEsFinal, orden: pasoOrden })
        if (error) throw error
        toast.success('Paso creado')
      }
      setIsPasoModal(false)
      resetPaso()
      cargar()
    } catch (e: any) {
      toast.error('Error', { description: e.message })
    } finally {
      setSaving(false)
    }
  }

  const eliminarPaso = async (p: PasoEscenario) => {
    const opcionesQueApuntan = opciones.filter(o => o.siguiente_paso_id === p.id)
    if (opcionesQueApuntan.length > 0 && !confirm(`Este paso es el "siguiente" de ${opcionesQueApuntan.length} opción(es). Esas opciones quedarán sin destino. ¿Continuar?`)) return
    if (opcionesQueApuntan.length === 0 && !confirm('¿Eliminar este paso y todas sus opciones?')) return
    try {
      await supabase.from('opciones_decision').delete().eq('paso_id', p.id)
      const { error } = await supabase.from('pasos_escenario').delete().eq('id', p.id)
      if (error) throw error
      toast.success('Paso eliminado')
      cargar()
    } catch (e: any) {
      toast.error('Error al eliminar', { description: e.message })
    }
  }

  // ---- OPCIÓN ----
  const resetOpcion = () => { setEditingOpcionId(null); setOpcTexto(''); setOpcNivel('correcta'); setOpcPuntaje(1.0); setOpcFeedback(''); setOpcSiguiente('') }
  const abrirCrearOpcion = (pasoId: string) => { resetOpcion(); setOpcionPasoId(pasoId); setIsOpcionModal(true) }
  const abrirEditarOpcion = (o: OpcionDecision) => {
    setEditingOpcionId(o.id)
    setOpcionPasoId(o.paso_id)
    setOpcTexto(o.texto_opcion)
    setOpcNivel(o.nivel_conocimiento)
    setOpcPuntaje(Number(o.puntaje))
    setOpcFeedback(o.retroalimentacion)
    setOpcSiguiente(o.siguiente_paso_id || '')
    setIsOpcionModal(true)
  }

  const guardarOpcion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!opcTexto.trim() || !opcFeedback.trim()) return toast.error('Texto y retroalimentación son obligatorios')
    setSaving(true)
    try {
      const payload = {
        paso_id: opcionPasoId!,
        texto_opcion: opcTexto,
        nivel_conocimiento: opcNivel,
        puntaje: opcPuntaje,
        retroalimentacion: opcFeedback,
        siguiente_paso_id: opcSiguiente === 'none' || opcSiguiente === '' ? null : opcSiguiente
      }
      if (editingOpcionId) {
        const { error } = await supabase.from('opciones_decision').update(payload).eq('id', editingOpcionId)
        if (error) throw error
        toast.success('Opción actualizada')
      } else {
        const { error } = await supabase.from('opciones_decision').insert(payload)
        if (error) throw error
        toast.success('Opción creada')
      }
      setIsOpcionModal(false)
      resetOpcion()
      cargar()
    } catch (e: any) {
      toast.error('Error', { description: e.message })
    } finally {
      setSaving(false)
    }
  }

  const eliminarOpcion = async (o: OpcionDecision) => {
    if (!confirm('¿Eliminar esta opción?')) return
    try {
      const { error } = await supabase.from('opciones_decision').delete().eq('id', o.id)
      if (error) throw error
      toast.success('Opción eliminada')
      cargar()
    } catch (e: any) {
      toast.error('Error', { description: e.message })
    }
  }

  const actualizarNivel = (nivel: NivelConocimiento) => {
    setOpcNivel(nivel)
    const found = NIVELES.find(n => n.value === nivel)
    if (found) setOpcPuntaje(found.puntaje)
  }

  const nombrePaso = (id: string | null) => {
    if (!id) return '— Sin destino (fin del camino)'
    const p = pasos.find(x => x.id === id)
    return p ? `Paso #${p.orden}: ${p.texto_narrativo.substring(0, 40)}...` : 'Desconocido'
  }

  if (loading) return <div className="min-h-screen bg-binary-pattern flex items-center justify-center"><Loader2 className="h-10 w-10 animate-spin text-[var(--color-blue-royal)]" /></div>

  return (
    <div className="min-h-screen bg-binary-pattern p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <Button variant="ghost" onClick={() => router.push('/admin/escenarios')} className="text-slate-500 hover:text-[var(--color-blue-dark)] hover:bg-white mb-4 rounded-full">
          <ArrowLeft className="mr-2 h-4 w-4" /> Volver a Escenarios
        </Button>

        <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-8 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <div>
            <h1 className="text-3xl font-display font-bold text-[var(--color-blue-dark)] flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-[var(--color-blue-soft)] flex items-center justify-center">
                <GitBranch className="h-6 w-6 text-[var(--color-blue-royal)]" />
              </div>
              Árbol de Decisión
            </h1>
            <p className="text-slate-500 mt-2 ml-1">
              {escenario?.nombre} · Caso #{escenario?.orden} · {escenario?.tema}
            </p>
          </div>
          <Button onClick={abrirCrearPaso} className="btn-primary h-11 px-6">
            <Plus className="mr-2 h-5 w-5" /> Nuevo Paso
          </Button>
        </div>

        {pasos.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-slate-500 shadow-sm">
            No hay pasos aún. Crea el primero. Luego agrega opciones que conecten con otros pasos.
          </div>
        )}

        <div className="space-y-6">
          {pasos.map((p) => {
            const pasoOpciones = opciones.filter(o => o.paso_id === p.id)
            return (
              <div key={p.id} className="bg-white rounded-2xl shadow-lg shadow-blue-900/5 overflow-hidden border border-slate-100">
                <div className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-3">
                        <Badge className="bg-[var(--color-blue-royal)] text-white text-sm px-3 py-1">Paso #{p.orden}</Badge>
                        {p.es_final && <Badge className="bg-[var(--color-orange-neon)] text-white"><Flag className="h-3 w-3 mr-1" /> FINAL</Badge>}
                      </div>
                      <p className="text-slate-800 text-lg leading-relaxed">{p.texto_narrativo}</p>
                    </div>
                    <div className="flex gap-2 ml-4">
                      <Button size="sm" variant="ghost" onClick={() => abrirEditarPaso(p)} className="text-slate-400 hover:text-[var(--color-blue-royal)] hover:bg-[var(--color-blue-soft)]"><Pencil className="h-4 w-4" /></Button>
                      <Button size="sm" variant="ghost" onClick={() => eliminarPaso(p)} className="text-slate-400 hover:text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-xl p-5 mt-6 border border-slate-100">
                    <div className="flex justify-between items-center mb-4">
                      <Label className="text-sm font-bold text-[var(--color-blue-dark)]">Opciones de decisión</Label>
                      <Button size="sm" variant="outline" onClick={() => abrirCrearOpcion(p.id)} className="border-[var(--color-blue-royal)] text-[var(--color-blue-royal)] hover:bg-[var(--color-blue-soft)] rounded-full">
                        <Plus className="h-3 w-3 mr-1" /> Agregar Opción
                      </Button>
                    </div>
                    {pasoOpciones.length === 0 ? (
                      <p className="text-slate-400 text-sm italic">Sin opciones. El usuario no podrá avanzar desde este paso.</p>
                    ) : (
                      <div className="space-y-3">
                        {pasoOpciones.map(o => (
                          <div key={o.id} className="bg-white p-4 rounded-xl border border-slate-200 flex justify-between items-start gap-3 shadow-sm">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <Badge 
                                  variant={o.nivel_conocimiento === 'correcta' ? 'default' : o.nivel_conocimiento === 'parcial' ? 'secondary' : 'destructive'}
                                  className={
                                    o.nivel_conocimiento === 'correcta' ? 'bg-[var(--color-blue-royal)]' : 
                                    o.nivel_conocimiento === 'parcial' ? 'bg-[var(--color-orange-neon)] text-white' : ''
                                  }
                                >
                                  {o.nivel_conocimiento}
                                </Badge>
                                <span className="text-xs font-semibold text-slate-500">Puntaje: {o.puntaje}</span>
                              </div>
                              <p className="text-sm font-medium text-slate-800">{o.texto_opcion}</p>
                              <p className="text-xs text-slate-500 mt-2"><strong>Feedback:</strong> {o.retroalimentacion}</p>
                              <p className="text-xs text-[var(--color-blue-royal)] font-semibold mt-2">→ {nombrePaso(o.siguiente_paso_id)}</p>
                            </div>
                            <div className="flex gap-1">
                              <Button size="sm" variant="ghost" onClick={() => abrirEditarOpcion(o)} className="text-slate-400 hover:text-[var(--color-blue-royal)]"><Pencil className="h-3 w-3" /></Button>
                              <Button size="sm" variant="ghost" onClick={() => eliminarOpcion(o)} className="text-slate-400 hover:text-red-500"><Trash2 className="h-3 w-3" /></Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* MODAL PASO */}
      <Dialog open={isPasoModal} onOpenChange={(open) => { setIsPasoModal(open); if (!open) resetPaso() }}>
        <DialogContent className="bg-white border-0 shadow-2xl max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-display text-[var(--color-blue-dark)]">{editingPasoId ? 'Editar Paso' : 'Nuevo Paso'}</DialogTitle>
            <DialogDescription className="text-slate-500">Este es un momento narrativo de la historia.</DialogDescription>
          </DialogHeader>
          <form onSubmit={guardarPaso} className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Texto narrativo</Label>
              <Textarea value={pasoTexto} onChange={(e) => setPasoTexto(e.target.value)} className="bg-slate-50 border-slate-200 text-slate-900 min-h-[100px] focus-visible:ring-[var(--color-blue-royal)]" placeholder="Ej: Recibes un correo sospechoso pidiendo tu contraseña..." required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-700 font-semibold">Orden</Label>
                <Input type="number" min="1" value={pasoOrden} onChange={(e) => setPasoOrden(parseInt(e.target.value))} className="bg-slate-50 border-slate-200 text-slate-900" />
              </div>
              <div className="space-y-2">
                <Label className="text-slate-700 font-semibold">¿Es final?</Label>
                <div className="flex items-center gap-2 h-10">
                  <input type="checkbox" checked={pasoEsFinal} onChange={(e) => setPasoEsFinal(e.target.checked)} className="h-5 w-5 rounded border-slate-300 text-[var(--color-blue-royal)] focus:ring-[var(--color-blue-royal)]" />
                  <span className="text-sm text-slate-600">Sí, aquí termina el caso</span>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={() => setIsPasoModal(false)} className="border-slate-300 text-slate-600 hover:bg-slate-100">Cancelar</Button>
              <Button type="submit" className="btn-primary h-10 px-6" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL OPCIÓN */}
      <Dialog open={isOpcionModal} onOpenChange={(open) => { setIsOpcionModal(open); if (!open) resetOpcion() }}>
        <DialogContent className="bg-white border-0 shadow-2xl max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-display text-[var(--color-blue-dark)]">{editingOpcionId ? 'Editar Opción' : 'Nueva Opción'}</DialogTitle>
            <DialogDescription className="text-slate-500">Define qué puede hacer el usuario y a dónde lo lleva.</DialogDescription>
          </DialogHeader>
          <form onSubmit={guardarOpcion} className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Texto de la opción</Label>
              <Input value={opcTexto} onChange={(e) => setOpcTexto(e.target.value)} className="bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)]" placeholder="Ej: Reportar el correo a soporte" required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-700 font-semibold">Nivel</Label>
                <Select value={opcNivel} onValueChange={(v) => actualizarNivel(v as NivelConocimiento)}>
                  <SelectTrigger className="bg-slate-50 border-slate-200 text-slate-900"><SelectValue /></SelectTrigger>
                  <SelectContent>{NIVELES.map(n => <SelectItem key={n.value} value={n.value}>{n.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-700 font-semibold">Puntaje</Label>
                <Input type="number" step="0.1" min="0" max="1" value={opcPuntaje} onChange={(e) => setOpcPuntaje(parseFloat(e.target.value))} className="bg-slate-50 border-slate-200 text-slate-900" />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Retroalimentación (lo que verá al final)</Label>
              <Textarea value={opcFeedback} onChange={(e) => setOpcFeedback(e.target.value)} className="bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)]" placeholder="Ej: Bien hecho. Reportar es la acción correcta." required />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-700 font-semibold">Siguiente paso</Label>
              {/* 👇 AQUÍ ESTÁ LA CORRECCIÓN DEL ERROR DE TYPESCRIPT 👇 */}
              <Select value={opcSiguiente} onValueChange={(v) => setOpcSiguiente(v || '')}>
                <SelectTrigger className="bg-slate-50 border-slate-200 text-slate-900"><SelectValue placeholder="Elige el siguiente paso" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Sin destino (fin del camino)</SelectItem>
                  {pasos.filter(p => p.id !== opcionPasoId).map(p => (
                    <SelectItem key={p.id} value={p.id}>Paso #{p.orden}: {p.texto_narrativo.substring(0, 50)}...</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={() => setIsOpcionModal(false)} className="border-slate-300 text-slate-600 hover:bg-slate-100">Cancelar</Button>
              <Button type="submit" className="btn-primary h-10 px-6" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}