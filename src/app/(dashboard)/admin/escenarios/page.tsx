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
import { Plus, Loader2, Gamepad2, Pencil, Trash2, ListTree, ArrowLeft } from 'lucide-react'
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
    <div className="min-h-screen bg-binary-pattern p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        
        {/* BOTÓN VOLVER */}
        <Button variant="ghost" onClick={() => router.push('/admin')} className="text-slate-500 hover:text-[var(--color-blue-dark)] hover:bg-white mb-4 rounded-full">
          <ArrowLeft className="mr-2 h-4 w-4" /> Volver al Panel
        </Button>

        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-8 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <div>
            <h1 className="text-3xl font-display font-bold text-[var(--color-blue-dark)] flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-[var(--color-blue-soft)] flex items-center justify-center">
                <Gamepad2 className="h-6 w-6 text-[var(--color-blue-royal)]" />
              </div>
              Gestión de Escenarios
            </h1>
            <p className="text-slate-500 mt-2 ml-1">Los 3 casos del RPG y sus árboles de decisión</p>
          </div>
          <Button onClick={abrirCrear} className="btn-primary h-11 px-6">
            <Plus className="mr-2 h-5 w-5" /> Nuevo Escenario
          </Button>
        </div>

        {/* Modal */}
        <Dialog open={isModalOpen} onOpenChange={(open) => { setIsModalOpen(open); if (!open) resetForm() }}>
          <DialogContent className="bg-white border-0 shadow-2xl max-w-md rounded-2xl">
            <DialogHeader>
              <DialogTitle className="text-2xl font-display text-[var(--color-blue-dark)]">
                {editingId ? 'Editar Escenario' : 'Crear Nuevo Escenario'}
              </DialogTitle>
              <DialogDescription className="text-slate-500">
                Define el nombre, tema y orden del caso.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleGuardar} className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label className="text-slate-700 font-semibold">Nombre</Label>
                <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: El Correo Falso" className="bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)]" required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-slate-700 font-semibold">Tema</Label>
                  <Select value={tema} onValueChange={(v) => setTema(v as Tema)}>
                    <SelectTrigger className="bg-slate-50 border-slate-200 text-slate-900">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>{TEMAS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-700 font-semibold">Orden (Día)</Label>
                  <Input type="number" min="1" max="4" value={orden} onChange={(e) => setOrden(parseInt(e.target.value))} className="bg-slate-50 border-slate-200 text-slate-900 focus-visible:ring-[var(--color-blue-royal)]" required />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)} className="border-slate-300 text-slate-600 hover:bg-slate-100">Cancelar</Button>
                <Button type="submit" className="btn-primary h-10 px-6" disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {editingId ? 'Actualizar' : 'Guardar'}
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
                <TableHead className="text-slate-600 font-bold py-4 w-20">Orden</TableHead>
                <TableHead className="text-slate-600 font-bold py-4">Nombre</TableHead>
                <TableHead className="text-slate-600 font-bold py-4">Tema</TableHead>
                <TableHead className="text-slate-600 font-bold py-4">Estado</TableHead>
                <TableHead className="text-slate-600 font-bold text-right py-4">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} className="text-center py-10"><Loader2 className="h-8 w-8 animate-spin mx-auto text-[var(--color-blue-royal)]" /></TableCell></TableRow>
              ) : escenarios.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center py-10 text-slate-500">No hay escenarios. ¡Crea el primero!</TableCell></TableRow>
              ) : escenarios.map(e => (
                <TableRow key={e.id} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                  <TableCell className="text-[var(--color-blue-royal)] font-bold text-xl py-4">#{e.orden}</TableCell>
                  <TableCell className="text-slate-800 font-medium py-4">{e.nombre}</TableCell>
                  <TableCell className="py-4">
                    <Badge variant="outline" className="text-[var(--color-blue-royal)] border-[var(--color-blue-royal)]/30 bg-[var(--color-blue-soft)]/50">
                      {e.tema}
                    </Badge>
                  </TableCell>
                  <TableCell className="py-4">
                    <Badge variant={e.activo ? "default" : "secondary"} className={e.activo ? "bg-[var(--color-blue-royal)]" : "bg-slate-300"}>
                      {e.activo ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right py-4">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" onClick={() => router.push(`/admin/escenarios/${e.id}/pasos`)} className="bg-[var(--color-blue-royal)] hover:bg-blue-700 text-white rounded-full px-4">
                        <ListTree className="h-4 w-4 mr-1" /> Pasos
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => abrirEditar(e)} className="text-slate-400 hover:text-[var(--color-blue-royal)] hover:bg-[var(--color-blue-soft)]">
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleEliminar(e)} className="text-slate-400 hover:text-red-500 hover:bg-red-50">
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