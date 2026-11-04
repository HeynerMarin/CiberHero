'use client'

import { useEffect, useState } from 'react'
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
import { Plus, Loader2, BookOpen, Pencil, Trash2 } from 'lucide-react'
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

      // Traer solo las preguntas activas
      const { data: preguntasData, error: errP } = await supabase
        .from('preguntas')
        .select('*')
        .eq('activo', true) // <--- FILTRO CLAVE
        .order('created_at', { ascending: false })
      if (errP) throw errP

      // Traer solo las opciones activas
      const { data: opcionesData, error: errO } = await supabase
        .from('opciones_respuesta')
        .select('*')
        .eq('activo', true) // <--- FILTRO CLAVE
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
        // Soft-delete de opciones viejas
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
      // Soft-delete en opciones
      const { error: errOpc } = await supabase.from('opciones_respuesta').update({ activo: false }).eq('pregunta_id', p.id)
      if (errOpc) throw errOpc

      // Soft-delete en pregunta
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
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-2">
            <BookOpen className="h-8 w-8 text-emerald-400" /> Gestión de Preguntas
          </h1>
          <p className="text-slate-400 mt-1">Administra el banco del Pre-test y Post-test</p>
        </div>
        <Button onClick={abrirCrear} className="bg-emerald-600 hover:bg-emerald-700">
          <Plus className="mr-2 h-4 w-4" /> Nueva Pregunta
        </Button>
      </div>

      <Dialog open={isModalOpen} onOpenChange={(open) => { setIsModalOpen(open); if (!open) resetForm() }}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Pregunta' : 'Crear Nueva Pregunta'}</DialogTitle>
            <DialogDescription className="text-slate-400">Completa los datos y las 4 opciones.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleGuardar} className="space-y-6 mt-4">
            <div className="space-y-2">
              <Label>Texto de la pregunta</Label>
              <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej: Recibes un correo..." className="bg-slate-800 border-slate-700 min-h-[100px]" required />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Tema</Label>
                <Select value={tema} onValueChange={(v) => setTema(v as Tema)}>
                  <SelectTrigger className="bg-slate-800 border-slate-700"><SelectValue /></SelectTrigger>
                  <SelectContent>{TEMAS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select value={tipo} onValueChange={(v) => setTipo(v as TipoPregunta)}>
                  <SelectTrigger className="bg-slate-800 border-slate-700"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="teorica">Teórica</SelectItem>
                    <SelectItem value="caso">Caso Práctico</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Instrumento</Label>
                <Select value={instrumentoTipo} onValueChange={(v) => setInstrumentoTipo(v as 'pre' | 'post')}>
                  <SelectTrigger className="bg-slate-800 border-slate-700"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pre">Pre-test</SelectItem>
                    <SelectItem value="post">Post-test</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-4">
              <Label className="text-lg text-emerald-400">Opciones de Respuesta</Label>
              {opciones.map((op, i) => (
                <div key={i} className="space-y-2 bg-slate-800/50 p-4 rounded-lg border border-slate-700">
                  <div className="flex items-center gap-2">
                    <Badge variant={op.nivel_conocimiento === 'correcta' ? 'default' : op.nivel_conocimiento === 'parcial' ? 'secondary' : 'destructive'}>
                      {op.nivel_conocimiento.toUpperCase()}
                    </Badge>
                    <span className="text-xs text-slate-400">Puntaje: {op.puntaje}</span>
                  </div>
                  <Input value={op.texto} onChange={(e) => actualizarOpcion(i, 'texto', e.target.value)} placeholder={`Texto opción ${op.nivel_conocimiento}`} className="bg-slate-900 border-slate-700" required />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingId ? 'Actualizar' : 'Guardar'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <div className="bg-slate-800/50 rounded-lg border border-slate-700 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-slate-700 hover:bg-slate-800/50">
              <TableHead className="text-slate-300">Texto</TableHead>
              <TableHead className="text-slate-300">Tema</TableHead>
              <TableHead className="text-slate-300">Tipo</TableHead>
              <TableHead className="text-slate-300">Opciones</TableHead>
              <TableHead className="text-slate-300 text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8"><Loader2 className="h-6 w-6 animate-spin mx-auto text-emerald-400" /></TableCell></TableRow>
            ) : preguntas.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8 text-slate-400">No hay preguntas. ¡Crea la primera!</TableCell></TableRow>
            ) : preguntas.map(p => (
              <TableRow key={p.id} className="border-slate-700 hover:bg-slate-800/50">
                <TableCell className="text-white max-w-md truncate">{p.texto}</TableCell>
                <TableCell><Badge variant="outline" className="text-emerald-400 border-emerald-400/30">{p.tema}</Badge></TableCell>
                <TableCell className="text-slate-300">{p.tipo}</TableCell>
                <TableCell className="text-slate-300">{p.opciones_respuesta?.length || 0}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => abrirEditar(p)} className="text-slate-300 hover:text-emerald-400"><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" onClick={() => handleEliminar(p)} className="text-slate-300 hover:text-red-400"><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}