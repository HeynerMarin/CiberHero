'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toast } from 'sonner'
import { Plus, Loader2, BookOpen, Pencil, Trash2, ArrowLeft } from 'lucide-react'
import type { Pregunta, Tema, TipoPregunta, OpcionRespuesta } from '@/types/database.types'

const TEMAS: { value: Tema; label: string }[] = [
  { value: 'phishing', label: 'Phishing' },
  { value: 'ing_social', label: 'Ingeniería Social' },
  { value: 'credenciales', label: 'Robo de Credenciales' },
  { value: 'malware', label: 'Malware' },
]

const OPCIONES_DEFECTO: OpcionRespuesta[] = [
  { texto: '', nivel_conocimiento: 'correcta', puntaje: 1.0 },
  { texto: '', nivel_conocimiento: 'parcial', puntaje: 0.5 },
  { texto: '', nivel_conocimiento: 'incorrecta', puntaje: 0.0 },
  { texto: '', nivel_conocimiento: 'desconocimiento', puntaje: 0.0 },
]

export default function PreguntasPage() {
  const router = useRouter()
  const [preguntas, setPreguntas] = useState<Pregunta[]>([])
  const [instrumentos, setInstrumentos] = useState<Record<string, 'pre' | 'post'>>({})
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const supabase = createClient()

  const [texto, setTexto] = useState('')
  const [tema, setTema] = useState<Tema>('phishing')
  const [tipo, setTipo] = useState<TipoPregunta>('caso')
  const [instrumentoTipo, setInstrumentoTipo] = useState<'pre' | 'post'>('pre')
  const [opciones, setOpciones] = useState<OpcionRespuesta[]>(OPCIONES_DEFECTO)

  const cargarPreguntas = async () => {
    setLoading(true)
    try {
      const { data: instData } = await supabase.from('instrumentos').select('id, tipo')
      const map: Record<string, 'pre' | 'post'> = {}
      ;(instData || []).forEach((i: any) => { map[i.id] = i.tipo })
      setInstrumentos(map)

      const { data: preguntasData, error: errP } = await supabase
        .from('preguntas')
        .select('*')
        .eq('activo', true)
        .order('created_at', { ascending: false })
      if (errP) throw errP

      const { data: opcionesData, error: errO } = await supabase
        .from('opciones_respuesta')
        .select('*')
        .eq('activo', true)
      if (errO) throw errO

      const completas = (preguntasData || []).map((p) => ({
        ...p,
        opciones_respuesta: (opcionesData || []).filter((o) => o.pregunta_id === p.id)
      }))
      setPreguntas(completas as unknown as Pregunta[])
    } catch (e: any) {
      toast.error('Error al cargar', { description: e.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { cargarPreguntas() }, [])

  const resetForm = () => {
    setEditingId(null)
    setTexto('')
    setTema('phishing')
    setTipo('caso')
    setInstrumentoTipo('pre')
    setOpciones(OPCIONES_DEFECTO.map(o => ({ ...o })))
  }

  const abrirCrear = () => { resetForm(); setIsModalOpen(true) }

  const abrirEditar = (p: Pregunta) => {
    setEditingId(p.id)
    setTexto(p.texto)
    setTema(p.tema)
    setTipo(p.tipo)
    setInstrumentoTipo(instrumentos[p.instrumento_id] || 'pre')
    setOpciones(p.opciones_respuesta.map(o => ({
      texto: o.texto,
      nivel_conocimiento: o.nivel_conocimiento,
      puntaje: o.puntaje
    })))
    setIsModalOpen(true)
  }

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!texto.trim()) return toast.error('El texto es obligatorio')
    if (opciones.some(op => !op.texto.trim())) return toast.error('Todas las opciones deben tener texto')

    setSaving(true)
    try {
      let instrumentoId: string
      const { data: inst } = await supabase.from('instrumentos').select('id').eq('tipo', instrumentoTipo).maybeSingle()
      if (inst) {
        instrumentoId = inst.id
      } else {
        const { data: nuevo, error } = await supabase.from('instrumentos').insert({ tipo: instrumentoTipo, forma: 'A', descripcion: `Instrumento ${instrumentoTipo}-test` }).select('id').single()
        if (error) throw error
        instrumentoId = nuevo!.id
      }

      let preguntaId: string

      if (editingId) {
        const { error } = await supabase.from('preguntas').update({ texto, tema, tipo, instrumento_id: instrumentoId }).eq('id', editingId)
        if (error) throw error
        await supabase.from('opciones_respuesta').update({ activo: false }).eq('pregunta_id', editingId)
        preguntaId = editingId
      } else {
        const { data: nueva, error } = await supabase.from('preguntas').insert({ texto, tema, tipo, instrumento_id: instrumentoId }).select().single()
        if (error) throw error
        preguntaId = nueva!.id
      }

      const opcionesInsert = opciones.map(op => ({
        pregunta_id: preguntaId,
        texto: op.texto,
        nivel_conocimiento: op.nivel_conocimiento,
        puntaje: op.puntaje,
        activo: true
      }))
      const { error: errOpc } = await supabase.from('opciones_respuesta').insert(opcionesInsert)
      if (errOpc) throw errOpc

      toast.success(editingId ? 'Pregunta actualizada' : 'Pregunta creada')
      setIsModalOpen(false)
      resetForm()
      cargarPreguntas()
    } catch (e: any) {
      toast.error('Error al guardar', { description: e.message })
    } finally {
      setSaving(false)
    }
  }

  const handleEliminar = async (p: Pregunta) => {
    if (!confirm(`¿Eliminar la pregunta "${p.texto.substring(0, 50)}..."?`)) return
    try {
      const { error: errOpc } = await supabase.from('opciones_respuesta').update({ activo: false }).eq('pregunta_id', p.id)
      if (errOpc) throw errOpc

      const { error } = await supabase.from('preguntas').update({ activo: false }).eq('id', p.id)
      if (error) throw error
      
      toast.success('Pregunta eliminada')
      cargarPreguntas()
    } catch (e: any) {
      toast.error('Error al eliminar', { description: e.message })
    }
  }

  const actualizarOpcion = (i: number, campo: keyof OpcionRespuesta, valor: any) => {
    const copia = [...opciones]
    copia[i] = { ...copia[i], [campo]: valor }
    setOpciones(copia)
  }

  return (
    <div className="min-h-screen bg-binary-pattern p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        
        {/* BOTÓN VOLVER */}
        <Button variant="ghost" onClick={() => router.push('/admin')} className="text-slate-500 hover:text-[var(--color-blue-dark)] hover:bg-white mb-4 rounded-full">
          <ArrowLeft className="mr-2 h-4 w-4" /> Volver al Panel
        </Button>

        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-8 bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
          <div>
            <h1 className="text-3xl font-display font-bold text-[var(--color-blue-dark)] flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-[var(--color-blue-soft)] flex items-center justify-center">
                <BookOpen className="h-6 w-6 text-[var(--color-blue-royal)]" />
              </div>
              Gestión de Preguntas
            </h1>
            <p className="text-slate-500 mt-2 ml-1">Administra el banco del Pre-test y Post-test</p>
          </div>
          <Button onClick={abrirCrear} className="btn-primary h-11 px-6">
            <Plus className="mr-2 h-5 w-5" /> Nueva Pregunta
          </Button>
        </div>

        {/* Modal Crear/Editar */}
        <Dialog open={isModalOpen} onOpenChange={(open) => { setIsModalOpen(open); if (!open) resetForm() }}>
          <DialogContent className="bg-white border-0 shadow-2xl max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl">
            <DialogHeader>
              <DialogTitle className="text-2xl font-display text-[var(--color-blue-dark)]">
                {editingId ? 'Editar Pregunta' : 'Crear Nueva Pregunta'}
              </DialogTitle>
              <DialogDescription className="text-slate-500">
                Completa los datos y las 4 opciones.
              </DialogDescription>
            </DialogHeader>
            
            <form onSubmit={handleGuardar} className="space-y-6 mt-4">
              <div className="space-y-2">
                <Label className="text-slate-700 font-semibold">Texto de la pregunta</Label>
                <Textarea 
                  value={texto} 
                  onChange={(e) => setTexto(e.target.value)} 
                  placeholder="Ej: Recibes un correo..." 
                  className="bg-slate-50 border-slate-200 text-slate-900 min-h-[100px] focus-visible:ring-[var(--color-blue-royal)]" 
                  required 
                />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label className="text-slate-700 font-semibold">Tema</Label>
                  <Select value={tema} onValueChange={(v) => setTema(v as Tema)}>
                    <SelectTrigger className="bg-slate-50 border-slate-200 text-slate-900">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TEMAS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-700 font-semibold">Tipo</Label>
                  <Select value={tipo} onValueChange={(v) => setTipo(v as TipoPregunta)}>
                    <SelectTrigger className="bg-slate-50 border-slate-200 text-slate-900">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="teorica">Teórica</SelectItem>
                      <SelectItem value="caso">Caso Práctico</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-700 font-semibold">Instrumento</Label>
                  <Select value={instrumentoTipo} onValueChange={(v) => setInstrumentoTipo(v as 'pre' | 'post')}>
                    <SelectTrigger className="bg-slate-50 border-slate-200 text-slate-900">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pre">Pre-test</SelectItem>
                      <SelectItem value="post">Post-test</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              
              <div className="space-y-4 pt-4 border-t border-slate-100">
                <Label className="text-lg font-display font-bold text-[var(--color-blue-royal)]">Opciones de Respuesta</Label>
                {opciones.map((op, i) => (
                  <div key={i} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="flex items-center gap-2">
                      <Badge 
                        variant={op.nivel_conocimiento === 'correcta' ? 'default' : op.nivel_conocimiento === 'parcial' ? 'secondary' : 'destructive'}
                        className={
                          op.nivel_conocimiento === 'correcta' ? 'bg-[var(--color-blue-royal)]' : 
                          op.nivel_conocimiento === 'parcial' ? 'bg-[var(--color-orange-neon)] text-white' : ''
                        }
                      >
                        {op.nivel_conocimiento.toUpperCase()}
                      </Badge>
                      <span className="text-xs font-semibold text-slate-500">Puntaje: {op.puntaje}</span>
                    </div>
                    <Input 
                      value={op.texto} 
                      onChange={(e) => actualizarOpcion(i, 'texto', e.target.value)} 
                      placeholder={`Texto opción ${op.nivel_conocimiento}`} 
                      className="bg-white border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)]" 
                      required 
                    />
                  </div>
                ))}
              </div>
              
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)} className="border-slate-300 text-slate-600 hover:bg-slate-100">
                  Cancelar
                </Button>
                <Button type="submit" className="btn-primary h-10 px-6" disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {editingId ? 'Actualizar Pregunta' : 'Guardar Pregunta'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Tabla */}
        <div className="bg-white rounded-2xl shadow-xl shadow-blue-900/5 border-0 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50 border-b border-slate-200 hover:bg-slate-50">
                <TableHead className="text-slate-600 font-bold py-4">Texto</TableHead>
                <TableHead className="text-slate-600 font-bold py-4">Instrumento</TableHead>
                <TableHead className="text-slate-600 font-bold py-4">Tema</TableHead>
                <TableHead className="text-slate-600 font-bold py-4">Tipo</TableHead>
                <TableHead className="text-slate-600 font-bold py-4">Opciones</TableHead>
                <TableHead className="text-slate-600 font-bold text-right py-4">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto text-[var(--color-blue-royal)]" />
                  </TableCell>
                </TableRow>
              ) : preguntas.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-slate-500">
                    No hay preguntas. ¡Crea la primera!
                  </TableCell>
                </TableRow>
              ) : preguntas.map(p => (
                <TableRow key={p.id} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                  <TableCell className="text-slate-800 font-medium max-w-md truncate py-4">{p.texto}</TableCell>
                  <TableCell className="py-4">
                    <Badge 
                      variant="outline" 
                      className={
                        instrumentos[p.instrumento_id] === 'pre' 
                          ? "text-[var(--color-blue-royal)] border-[var(--color-blue-royal)]/30 bg-[var(--color-blue-soft)]" 
                          : "text-[var(--color-purple-dark)] border-[var(--color-purple-dark)]/30 bg-purple-50"
                      }
                    >
                      {instrumentos[p.instrumento_id] === 'pre' ? 'PRE-TEST' : 'POST-TEST'}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-4">
                    <Badge variant="outline" className="text-slate-600 border-slate-300 bg-slate-50">
                      {p.tema}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-slate-500 py-4">{p.tipo}</TableCell>
                  <TableCell className="text-slate-500 py-4">
                    <span className="bg-slate-100 text-slate-600 py-1 px-3 rounded-full text-xs font-bold">
                      {p.opciones_respuesta?.length || 0} opciones
                    </span>
                  </TableCell>
                  <TableCell className="text-right py-4">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => abrirEditar(p)} className="text-slate-400 hover:text-[var(--color-blue-royal)] hover:bg-[var(--color-blue-soft)]">
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleEliminar(p)} className="text-slate-400 hover:text-red-500 hover:bg-red-50">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}