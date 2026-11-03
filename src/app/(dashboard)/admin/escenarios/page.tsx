'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toast } from 'sonner'
import { Plus, Loader2, Gamepad2, Pencil, Trash2, ListTree } from 'lucide-react'
import type { Escenario, Tema } from '@/types/database.types'

const TEMAS: { value: Tema; label: string }[] = [
  { value: 'phishing', label: 'Phishing' },
  { value: 'ing_social', label: 'Ingeniería Social' },
  { value: 'credenciales', label: 'Robo de Credenciales' },
  { value: 'malware', label: 'Malware' },
]

export default function EscenariosPage() {
  const router = useRouter()
  const [escenarios, setEscenarios] = useState<Escenario[]>([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const supabase = createClient()

  const [nombre, setNombre] = useState('')
  const [tema, setTema] = useState<Tema>('phishing')
  const [orden, setOrden] = useState(1)

  const cargar = async () => {
    setLoading(true)
    const { data, error } = await supabase.from('escenarios').select('*').order('orden', { ascending: true })
    if (error) toast.error('Error al cargar', { description: error.message })
    else setEscenarios((data || []) as Escenario[])
    setLoading(false)
  }

  useEffect(() => { cargar() }, [])

  const resetForm = () => { setEditingId(null); setNombre(''); setTema('phishing'); setOrden(escenarios.length + 1) }
  const abrirCrear = () => { resetForm(); setIsModalOpen(true) }
  const abrirEditar = (e: Escenario) => {
    setEditingId(e.id)
    setNombre(e.nombre)
    setTema(e.tema)
    setOrden(e.orden)
    setIsModalOpen(true)
  }

  const handleGuardar = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!nombre.trim()) return toast.error('El nombre es obligatorio')
    setSaving(true)
    try {
      if (editingId) {
        const { error } = await supabase.from('escenarios').update({ nombre, tema, orden }).eq('id', editingId)
        if (error) throw error
        toast.success('Escenario actualizado')
      } else {
        const { error } = await supabase.from('escenarios').insert({ nombre, tema, orden })
        if (error) throw error
        toast.success('Escenario creado')
      }
      setIsModalOpen(false)
      resetForm()
      cargar()
    } catch (e: any) {
      toast.error('Error', { description: e.message })
    } finally {
      setSaving(false)
    }
  }

  const handleEliminar = async (e: Escenario) => {
    if (!confirm(`¿Eliminar el escenario "${e.nombre}"? Se borrarán sus pasos y opciones.`)) return
    try {
      // ON DELETE RESTRICT en pasos → borramos primero los hijos
      const { data: pasos } = await supabase.from('pasos_escenario').select('id').eq('escenario_id', e.id)
      if (pasos && pasos.length > 0) {
        const pasoIds = pasos.map(p => p.id)
        await supabase.from('opciones_decision').delete().in('paso_id', pasoIds)
        await supabase.from('pasos_escenario').delete().in('id', pasoIds)
      }
      const { error } = await supabase.from('escenarios').delete().eq('id', e.id)
      if (error) throw error
      toast.success('Escenario eliminado')
      cargar()
    } catch (e: any) {
      toast.error('Error al eliminar', { description: e.message })
    }
  }

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-2">
            <Gamepad2 className="h-8 w-8 text-emerald-400" /> Gestión de Escenarios
          </h1>
          <p className="text-slate-400 mt-1">Los 4 casos del RPG y sus árboles de decisión</p>
        </div>
        <Button onClick={abrirCrear} className="bg-emerald-600 hover:bg-emerald-700">
          <Plus className="mr-2 h-4 w-4" /> Nuevo Escenario
        </Button>
      </div>

      <Dialog open={isModalOpen} onOpenChange={(open) => { setIsModalOpen(open); if (!open) resetForm() }}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Escenario' : 'Crear Nuevo Escenario'}</DialogTitle>
            <DialogDescription className="text-slate-400">Define el nombre, tema y orden del caso.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleGuardar} className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Nombre</Label>
              <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: El Correo Falso" className="bg-slate-800 border-slate-700" required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tema</Label>
                <Select value={tema} onValueChange={(v) => setTema(v as Tema)}>
                  <SelectTrigger className="bg-slate-800 border-slate-700"><SelectValue /></SelectTrigger>
                  <SelectContent>{TEMAS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Orden (Día)</Label>
                <Input type="number" min="1" max="4" value={orden} onChange={(e) => setOrden(parseInt(e.target.value))} className="bg-slate-800 border-slate-700" required />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4">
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
              <TableHead className="text-slate-300 w-20">Orden</TableHead>
              <TableHead className="text-slate-300">Nombre</TableHead>
              <TableHead className="text-slate-300">Tema</TableHead>
              <TableHead className="text-slate-300">Estado</TableHead>
              <TableHead className="text-slate-300 text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8"><Loader2 className="h-6 w-6 animate-spin mx-auto text-emerald-400" /></TableCell></TableRow>
            ) : escenarios.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8 text-slate-400">No hay escenarios. ¡Crea el primero!</TableCell></TableRow>
            ) : escenarios.map(e => (
              <TableRow key={e.id} className="border-slate-700 hover:bg-slate-800/50">
                <TableCell className="text-white font-bold text-lg">#{e.orden}</TableCell>
                <TableCell className="text-white font-medium">{e.nombre}</TableCell>
                <TableCell><Badge variant="outline" className="text-emerald-400 border-emerald-400/30">{e.tema}</Badge></TableCell>
                <TableCell><Badge variant={e.activo ? "default" : "secondary"} className={e.activo ? "bg-emerald-600" : "bg-slate-600"}>{e.activo ? 'Activo' : 'Inactivo'}</Badge></TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" onClick={() => router.push(`/admin/escenarios/${e.id}/pasos`)} className="bg-emerald-600 hover:bg-emerald-700"><ListTree className="h-4 w-4 mr-1" /> Pasos</Button>
                    <Button size="sm" variant="ghost" onClick={() => abrirEditar(e)} className="text-slate-300 hover:text-emerald-400"><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" onClick={() => handleEliminar(e)} className="text-slate-300 hover:text-red-400"><Trash2 className="h-4 w-4" /></Button>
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