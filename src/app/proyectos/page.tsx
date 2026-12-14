'use client'

import { useEffect, useState } from 'react'
import { obtenerProyectos, obtenerClientes, eliminarProyecto, actualizarProyecto, formatearFecha } from '@/lib/db'
import type { Proyecto, Cliente } from '@/types'
import { useAuth } from '@/hooks/useAuth'
import { FolderKanban, Plus, Search, Filter, Trash2, CalendarDays, Building2, Pencil, Check, X, ChevronDown, ChevronUp, Download, MessageSquare, Link2, ArrowDownUp, Copy } from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import ModalNuevoProyecto from '@/components/forms/ModalNuevoProyecto'
import ModalComentarios from '@/components/forms/ModalComentarios'
import NextLink from 'next/link'

const BADGE_EMPRESA: Record<string, string> = {
  'OKINAWATEC': 'badge-okinawatec',
  'TECH SOLUTIONS': 'badge-tech',
  'QUANTIC': 'badge-quantic',
}

const ESTADO_BADGE: Record<string, string> = {
  activo: 'bg-green-900/40 text-green-300 border-green-700/40',
  completado: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
  suspendido: 'bg-red-900/40 text-red-300 border-red-700/40',
}

function BotonCopiar({ valor, etiqueta = 'Dato' }: { valor?: string | number | null; etiqueta?: string }) {
  const [copiado, setCopiado] = useState(false)
  if (!valor && valor !== 0) return null

  const manejarCopia = (e: React.MouseEvent) => {
    e.stopPropagation()
    navigator.clipboard.writeText(String(valor))
    setCopiado(true)
    toast.success(`${etiqueta} copiado`, { duration: 1500 })
    setTimeout(() => setCopiado(false), 1500)
  }

  return (
    <button
      type="button"
      onClick={manejarCopia}
      title={`Copiar ${etiqueta}`}
      className="inline-flex items-center justify-center p-1 rounded text-slate-400 hover:text-cyan-300 hover:bg-slate-800/70 transition-colors shrink-0"
    >
      {copiado ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
    </button>
  )
}

function sumarMeses(fechaStr: string, meses: number): string {
  if (!fechaStr) return ''
  const [y, m, d] = fechaStr.split('-').map(Number)
  if (!y || !m || !d) return ''
  const fecha = new Date(y, m - 1 + meses, d)
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`
}

function calcularProgreso(inicioStr: string, finStr: string): number {
  if (!inicioStr || !finStr) return 0
  const i = new Date(inicioStr).getTime()
  const f = new Date(finStr).getTime()
  const h = new Date().getTime()
  if (Number.isNaN(i) || Number.isNaN(f) || f <= i) return 0
  if (h <= i) return 0
  if (h >= f) return 100
  return Math.round(((h - i) / (f - i)) * 100)
}

export default function ProyectosPage() {
  const [ultimoId, setUltimoId] = useState<string | null>(null)
  const { isAdmin, tienePermiso } = useAuth()
  const [proyectos, setProyectos] = useState<Proyecto[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [loading, setLoading] = useState(true)

  // Filtros compactos
  const [busqueda, setBusqueda] = useState('')
  const [filtroEmpresa, setFiltroEmpresa] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('activo')
  const [filtroCliente, setFiltroCliente] = useState('')
  const [orden, setOrden] = useState<'progreso-asc' | 'progreso-desc' | 'recientes' | 'antiguos'>('progreso-asc')

  // Paginación
  const [paginaActual, setPaginaActual] = useState(1)
  const porPagina = 6

  const [modalAbierto, setModalAbierto] = useState(false)
  const [proyectoComentarios, setProyectoComentarios] = useState<Proyecto | null>(null)
  const [proyectoARenovar, setProyectoARenovar] = useState<Proyecto | null>(null)

  const [expandido, setExpandido] = useState<string | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const [editData, setEditData] = useState<Partial<Proyecto> & { fechaFinManual?: string; editarFechaFin?: boolean }>({})

  const cargar = async () => {
    setLoading(true)
    const [p, c] = await Promise.all([obtenerProyectos(), obtenerClientes()])
    setProyectos(p)
    setClientes(c)
    setLoading(false)
  }

  useEffect(() => { cargar() }, [])

  // Reiniciar a página 1 cuando cambian filtros o búsqueda
  useEffect(() => {
    setPaginaActual(1)
  }, [busqueda, filtroEmpresa, filtroEstado, filtroCliente, orden])

  let proyectosFiltrados = proyectos.filter(p => {
    const q = busqueda.toLowerCase()
    const coincideBusqueda = !q ||
      p.nombre.toLowerCase().includes(q) ||
      p.clienteNombre.toLowerCase().includes(q) ||
      p.solucion.toLowerCase().includes(q) ||
      (p.numeroContrato || '').toLowerCase().includes(q)
    return coincideBusqueda &&
      (!filtroEmpresa || p.empresa === filtroEmpresa) &&
      (filtroEstado === 'todos' || !filtroEstado || p.estado === filtroEstado) &&
      (!filtroCliente || p.clienteId === filtroCliente)
  })

  proyectosFiltrados = proyectosFiltrados.sort((a, b) => {
    const progA = calcularProgreso(a.fechaInicio, a.fechaFin)
    const progB = calcularProgreso(b.fechaInicio, b.fechaFin)
    if (orden === 'progreso-asc') return progA - progB
    if (orden === 'progreso-desc') return progB - progA
    if (orden === 'recientes') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    if (orden === 'antiguos') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    return 0
  })

  const totalPaginas = Math.max(1, Math.ceil(proyectosFiltrados.length / porPagina))
  const paginaSegura = Math.min(paginaActual, totalPaginas)
  const proyectosPaginados = proyectosFiltrados.slice((paginaSegura - 1) * porPagina, paginaSegura * porPagina)

  const exportarExcel = () => {
    const headers = ['Nombre', 'Cliente', 'Empresa', 'Contratista', 'N° Contrato', 'F. Contrato', 'Solución', 'Plazo', 'Fecha Inicio', 'Fecha Fin', 'Progreso (%)', 'Estado']
    const filas = proyectosFiltrados.map(p => [
      p.nombre, p.clienteNombre, p.empresa, p.contratista,
      p.numeroContrato, p.fechaContrato ? formatearFecha(p.fechaContrato) : '', p.solucion, `${p.plazo} meses`,
      formatearFecha(p.fechaInicio), formatearFecha(p.fechaFin), `${calcularProgreso(p.fechaInicio, p.fechaFin)}%`, p.estado,
    ])
    const csv = [headers, ...filas].map(f => f.map(v => `"${v}"`).join(',')).join('\n')
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `proyectos_${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Exportado correctamente')
  }

  const iniciarEdicion = (p: Proyecto) => {
    setEditando(p.id)
    setEditData({
      nombre: p.nombre,
      clienteId: p.clienteId,
      clienteNombre: p.clienteNombre,
      contratista: p.contratista,
      numeroContrato: p.numeroContrato,
      fechaContrato: p.fechaContrato,
      solucion: p.solucion,
      plazo: p.plazo,
      fechaInicio: p.fechaInicio,
      fechaFin: p.fechaFin,
      fechaFinManual: p.fechaFin || sumarMeses(p.fechaInicio || '', p.plazo || 12),
      editarFechaFin: false,
      estado: p.estado,
      linkDrive: (p as any).linkDrive || '',
    })
  }

  const guardarEdicion = async (id: string) => {
    try {
      const calculada = sumarMeses(editData.fechaInicio || '', editData.plazo || 12)
      const fechaFinFinal = editData.editarFechaFin && editData.fechaFinManual
        ? editData.fechaFinManual
        : (editData.fechaFin || calculada)

      const clienteSeleccionado = clientes.find(c => c.id === editData.clienteId)

      const datosActualizados: any = {
        nombre: editData.nombre,
        clienteId: editData.clienteId,
        contratista: editData.contratista,
        numeroContrato: editData.numeroContrato,
        fechaContrato: editData.fechaContrato === undefined ? '' : editData.fechaContrato,
        solucion: editData.solucion,
        plazo: editData.plazo,
        fechaInicio: editData.fechaInicio,
        fechaFin: fechaFinFinal,
        estado: editData.estado,
        linkDrive: editData.linkDrive || '',
        clienteNombre: clienteSeleccionado?.nombre || editData.clienteNombre,
        empresa: editData.contratista === 'TECH SOLUTIONS' ? 'TECH SOLUTIONS'
          : editData.contratista === 'QUANTIC' ? 'QUANTIC' : 'OKINAWATEC',
      }

      await actualizarProyecto(id, datosActualizados)
      toast.success('Proyecto actualizado')
      setEditando(null)
      cargar()
      setTimeout(() => {
        setUltimoId(null)
        requestAnimationFrame(() => {
          setUltimoId(id)
          setTimeout(() => setUltimoId(null), 5500)
        })
      }, 300)
    } catch (err) {
      console.error(err)
      toast.error('Error al guardar')
    }
  }

  const handleEliminar = async (id: string, nombre: string) => {
    if (!confirm(`¿Eliminar el proyecto "${nombre}"?`)) return
    await eliminarProyecto(id)
    toast.success('Proyecto eliminado')
    cargar()
  }

  const limpiarFiltros = () => {
    setBusqueda(''); setFiltroEmpresa(''); setFiltroEstado('activo'); setFiltroCliente(''); setOrden('progreso-asc'); setPaginaActual(1)
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-white flex items-center gap-2">
            <FolderKanban className="w-6 h-6 text-blue-400" /> Proyectos
          </h1>
          <p className="text-slate-400 text-sm mt-0.5">
            {proyectos.length} proyectos en total · Mostrando {proyectosFiltrados.length} filtrados
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportarExcel} className="btn-secondary">
            <Download className="w-4 h-4" /> Exportar
          </button>
          {tienePermiso('proyectos_agregar') && (
            <button onClick={() => { setProyectoARenovar(null); setModalAbierto(true); }} className="btn-primary">
              <Plus className="w-4 h-4" /> Nuevo proyecto
            </button>
          )}
        </div>
      </div>

      {/* FILTROS */}
      <div className="bg-[#0d1526] border border-[#1e3a8a]/40 rounded-xl p-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[200px] flex items-center gap-2 bg-[#111d35] border border-slate-700/50 rounded-lg px-3 py-1.5 focus-within:border-blue-500/50 transition-colors">
            <Search className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <input
              className="bg-transparent border-none outline-none text-xs text-slate-200 w-full placeholder:text-slate-500"
              placeholder="Buscar proyecto, solución o contrato..."
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
            />
          </div>

          <div className="flex items-center bg-[#111d35] border border-slate-700/50 rounded-lg px-3 py-1">
            <Filter className="w-3.5 h-3.5 text-slate-400 mr-2 flex-shrink-0" />
            <select className="bg-transparent text-xs text-slate-300 border-none outline-none cursor-pointer py-0.5 pr-2 focus:ring-0 [&>option]:bg-[#111d35]" value={filtroEmpresa} onChange={e => setFiltroEmpresa(e.target.value)}>
              <option value="">Empresa: Todas</option>
              <option value="OKINAWATEC">Okinawatec</option>
              <option value="TECH SOLUTIONS">Tech Solutions</option>
              <option value="QUANTIC">Quantic</option>
            </select>
            <div className="w-px h-3.5 bg-slate-700 mx-2"></div>
            <select className="bg-transparent text-xs text-slate-300 border-none outline-none cursor-pointer py-0.5 pr-2 focus:ring-0 [&>option]:bg-[#111d35] max-w-[140px]" value={filtroCliente} onChange={e => setFiltroCliente(e.target.value)}>
              <option value="">Cliente: Todos</option>
              {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
            <div className="w-px h-3.5 bg-slate-700 mx-2"></div>
            <select className="bg-transparent text-xs text-slate-300 border-none outline-none cursor-pointer py-0.5 pr-1 focus:ring-0 [&>option]:bg-[#111d35]" value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)}>
              <option value="todos">Estado: Todos</option>
              <option value="activo">Activo</option>
              <option value="completado">Completado</option>
              <option value="suspendido">Suspendido</option>
            </select>
          </div>

          <div className="flex items-center gap-2 bg-[#111d35] border border-slate-700/50 rounded-lg px-3 py-1 ml-auto">
            <ArrowDownUp className="w-3.5 h-3.5 text-slate-400" />
            <select className="bg-transparent text-xs text-slate-300 border-none outline-none cursor-pointer py-0.5 focus:ring-0 [&>option]:bg-[#111d35]" value={orden} onChange={e => setOrden(e.target.value as any)}>
              <option value="progreso-asc">Menor progreso (Nuevos)</option>
              <option value="progreso-desc">Mayor progreso (Avanzados)</option>
              <option value="recientes">Fecha de creación (Más recientes)</option>
              <option value="antiguos">Fecha de creación (Más antiguos)</option>
            </select>
          </div>

          {(busqueda || filtroEmpresa || filtroCliente || filtroEstado !== 'activo' || orden !== 'progreso-asc') && (
            <button onClick={limpiarFiltros} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800/50 text-slate-400 hover:text-white hover:bg-slate-700/50 border border-transparent hover:border-slate-600/50 transition-all">
              <X className="w-3 h-3" /> Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Contenido */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : proyectosPaginados.length === 0 ? (
        <div className="card text-center py-16">
          <FolderKanban className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400">No se encontraron proyectos</p>
          {tienePermiso('proyectos_agregar') && (
            <button onClick={() => { setProyectoARenovar(null); setModalAbierto(true); }} className="btn-primary mx-auto mt-4">
              <Plus className="w-4 h-4" /> Crear proyecto
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {proyectosPaginados.map(p => {
              const progreso = calcularProgreso(p.fechaInicio, p.fechaFin)
              const tituloPrincipal = p.solucion || p.nombre
              return (
                <div
                  key={p.id}
                  className={clsx(
                    'card-hover flex flex-col gap-3',
                    expandido === p.id && 'border-blue-500/50',
                    ultimoId === p.id && 'highlight-new'
                  )}
                >
                  {/* Título + estado */}
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="flex-1 min-w-0 cursor-pointer"
                      onClick={() => setExpandido(expandido === p.id ? null : p.id)}
                    >
                      <div className="flex items-start gap-1">
                        <p className="font-semibold text-white text-sm leading-snug break-words hover:text-blue-300 transition-colors">
                          {tituloPrincipal}
                        </p>
                        <BotonCopiar valor={tituloPrincipal} etiqueta="Solución / Proyecto" />
                      </div>
                      {p.solucion && (
                        <div className="flex items-start gap-1 mt-0.5">
                          <p className="text-slate-400 text-xs leading-snug break-words">{p.nombre}</p>
                          <BotonCopiar valor={p.nombre} etiqueta="Nombre del proyecto" />
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span className={clsx('text-xs px-2 py-0.5 rounded-full border', ESTADO_BADGE[p.estado])}>
                        {p.estado}
                      </span>
                      <button
                        onClick={() => setExpandido(expandido === p.id ? null : p.id)}
                        className="text-slate-500 hover:text-white transition-colors"
                      >
                        {expandido === p.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <span className={BADGE_EMPRESA[p.empresa] || 'badge-okinawatec'}>{p.empresa}</span>
                  </div>

                  {/* Barra de progreso */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                      <span>Progreso del servicio</span>
                      <span className={progreso >= 90 ? 'text-red-400' : progreso >= 50 ? 'text-amber-400' : 'text-green-400'}>{progreso}%</span>
                    </div>
                    <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={clsx("h-full rounded-full transition-all duration-500", progreso >= 90 ? 'bg-red-500' : progreso >= 50 ? 'bg-amber-500' : 'bg-green-500')}
                        style={{ width: `${progreso}%` }}
                      />
                    </div>
                  </div>

                  {/* Info básica */}
                  <div className="space-y-1.5 text-xs text-slate-400">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-start gap-2 min-w-0">
                        <Building2 className="w-3.5 h-3.5 flex-shrink-0 text-slate-500 mt-0.5" />
                        <span className="font-medium text-slate-300 break-words">{p.clienteNombre}</span>
                      </div>
                      <BotonCopiar valor={p.clienteNombre} etiqueta="Cliente" />
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <CalendarDays className="w-3.5 h-3.5 flex-shrink-0 text-slate-500" />
                        <span>
                          {p.fechaInicio ? formatearFecha(p.fechaInicio) : '—'} → {p.fechaFin ? formatearFecha(p.fechaFin) : '—'}
                        </span>
                      </div>
                      <BotonCopiar
                        valor={`${p.fechaInicio ? formatearFecha(p.fechaInicio) : ''} - ${p.fechaFin ? formatearFecha(p.fechaFin) : ''}`}
                        etiqueta="Fechas"
                      />
                    </div>
                  </div>

                  {/* Panel expandido */}
                  {expandido === p.id && (
                    <div className="border-t border-[#1e3a8a]/30 pt-3 mt-1 space-y-3 animate-fade-in">
                      {editando === p.id ? (
                        <div className="space-y-3">
                          <div>
                            <label className="label">Nombre del proyecto</label>
                            <input
                              className="input-field"
                              value={editData.nombre || ''}
                              onChange={e => setEditData(d => ({ ...d, nombre: e.target.value }))}
                            />
                          </div>
                          <div>
                            <label className="label">Cliente</label>
                            <select
                              className="input-field"
                              value={editData.clienteId || ''}
                              onChange={e => setEditData(d => ({ ...d, clienteId: e.target.value }))}
                            >
                              {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="label">Solución / Equipo</label>
                            <input
                              className="input-field"
                              value={editData.solucion || ''}
                              onChange={e => setEditData(d => ({ ...d, solucion: e.target.value }))}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="label">Contratista</label>
                              <select
                                className="input-field"
                                value={editData.contratista || ''}
                                onChange={e => setEditData(d => ({ ...d, contratista: e.target.value }))}
                              >
                                <option value="GRUPO OKINAWATEC">GRUPO OKINAWATEC</option>
                                <option value="TECH SOLUTIONS">TECH SOLUTIONS</option>
                                <option value="QUANTIC">QUANTIC</option>
                              </select>
                            </div>
                            <div>
                              <label className="label">N° Contrato</label>
                              <input
                                className="input-field"
                                value={editData.numeroContrato || ''}
                                onChange={e => setEditData(d => ({ ...d, numeroContrato: e.target.value }))}
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="label text-[10px]">F. Contrato</label>
                              <input
                                type="date"
                                className="input-field"
                                value={editData.fechaContrato || ''}
                                onChange={e => setEditData(d => ({ ...d, fechaContrato: e.target.value }))}
                              />
                            </div>
                            <div>
                              <label className="label text-[10px]">F. Inicio</label>
                              <input
                                type="date"
                                className="input-field"
                                value={editData.fechaInicio || ''}
                                onChange={e => setEditData(d => ({ ...d, fechaInicio: e.target.value }))}
                              />
                            </div>
                            <div>
                              <label className="label text-[10px]">Plazo</label>
                              <select
                                className="input-field"
                                value={editData.plazo || 12}
                                onChange={e => setEditData(d => ({ ...d, plazo: Number(e.target.value) }))}
                              >
                                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24, 30, 36, 48, 60].map(m => (
                                  <option key={m} value={m}>{m} {m === 1 ? 'mes' : 'meses'}</option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {/* Editar Fecha Fin directamente */}
                          <div className="bg-[#0d1526] border border-[#1e3a8a]/40 rounded-lg p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-slate-400">
                                Fecha fin:{' '}
                                <strong className="text-cyan-400">
                                  {(editData.editarFechaFin ? editData.fechaFinManual : (editData.fechaFin || sumarMeses(editData.fechaInicio || '', editData.plazo || 12)))
                                    ? formatearFecha(editData.editarFechaFin ? (editData.fechaFinManual || '') : (editData.fechaFin || sumarMeses(editData.fechaInicio || '', editData.plazo || 12)))
                                    : '—'}
                                </strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const actual = editData.fechaFin || sumarMeses(editData.fechaInicio || '', editData.plazo || 12)
                                  setEditData(d => ({
                                    ...d,
                                    editarFechaFin: !d.editarFechaFin,
                                    fechaFinManual: d.fechaFinManual || actual
                                  }))
                                }}
                                className="text-[11px] text-blue-400 hover:text-blue-300 underline"
                              >
                                {editData.editarFechaFin ? 'Usar calculada' : 'Editar fecha fin'}
                              </button>
                            </div>
                            {editData.editarFechaFin && (
                              <input
                                type="date"
                                className="input-field py-1 text-xs"
                                value={editData.fechaFinManual || ''}
                                onChange={e => setEditData(d => ({ ...d, fechaFinManual: e.target.value, fechaFin: e.target.value }))}
                              />
                            )}
                          </div>

                          <div>
                            <label className="label">Estado</label>
                            <select
                              className="input-field"
                              value={editData.estado || 'activo'}
                              onChange={e => setEditData(d => ({ ...d, estado: e.target.value as any }))}
                            >
                              <option value="activo">Activo</option>
                              <option value="completado">Completado</option>
                              <option value="suspendido">Suspendido</option>
                            </select>
                          </div>
                          <div>
                            <label className="label">Link Google Drive</label>
                            <input
                              className="input-field"
                              placeholder="https://drive.google.com/..."
                              value={(editData as any).linkDrive || ''}
                              onChange={e => setEditData(d => ({ ...d, linkDrive: e.target.value }))}
                            />
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => guardarEdicion(p.id)} className="btn-primary text-xs">
                              <Check className="w-3.5 h-3.5" /> Guardar
                            </button>
                            <button onClick={() => setEditando(null)} className="btn-secondary text-xs">
                              <X className="w-3.5 h-3.5" /> Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2.5 text-xs">
                          {p.solucion && (
                            <div>
                              <p className="text-slate-500">Solución</p>
                              <div className="flex items-start justify-between gap-1">
                                <p className="text-slate-200 break-words">{p.solucion}</p>
                                <BotonCopiar valor={p.solucion} etiqueta="Solución" />
                              </div>
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <p className="text-slate-500">Contratista</p>
                              <div className="flex items-center justify-between gap-1">
                                <p className="text-slate-200 break-words">{p.contratista || '—'}</p>
                                <BotonCopiar valor={p.contratista} etiqueta="Contratista" />
                              </div>
                            </div>
                            <div>
                              <p className="text-slate-500">N° Contrato</p>
                              <div className="flex items-start justify-between gap-1">
                                <p className="text-slate-200 break-words leading-snug">{p.numeroContrato || '—'}</p>
                                <BotonCopiar valor={p.numeroContrato} etiqueta="N° Contrato" />
                              </div>
                            </div>
                            <div>
                              <p className="text-slate-500">Fecha del Contrato</p>
                              <div className="flex items-center justify-between gap-1">
                                <p className="text-slate-200">{p.fechaContrato ? formatearFecha(p.fechaContrato) : '—'}</p>
                                <BotonCopiar valor={p.fechaContrato ? formatearFecha(p.fechaContrato) : ''} etiqueta="Fecha de contrato" />
                              </div>
                            </div>
                            <div>
                              <p className="text-slate-500">Plazo Total</p>
                              <div className="flex items-center justify-between gap-1">
                                <p className="text-slate-200">{p.plazo} meses</p>
                                <BotonCopiar valor={`${p.plazo} meses`} etiqueta="Plazo" />
                              </div>
                            </div>
                            <div>
                              <p className="text-slate-500">Fecha Inicio</p>
                              <div className="flex items-center justify-between gap-1">
                                <p className="text-slate-200">{p.fechaInicio ? formatearFecha(p.fechaInicio) : '—'}</p>
                                <BotonCopiar valor={p.fechaInicio ? formatearFecha(p.fechaInicio) : ''} etiqueta="Fecha inicio" />
                              </div>
                            </div>
                            <div>
                              <p className="text-slate-500">Fecha Fin</p>
                              <div className="flex items-center justify-between gap-1">
                                <p className="text-slate-200">{p.fechaFin ? formatearFecha(p.fechaFin) : '—'}</p>
                                <BotonCopiar valor={p.fechaFin ? formatearFecha(p.fechaFin) : ''} etiqueta="Fecha fin" />
                              </div>
                            </div>
                            {(p as any).linkDrive && (
                              <div className="col-span-2">
                                <p className="text-slate-500">Google Drive</p>
                                <div className="flex items-center justify-between gap-2 mt-0.5">
                                  <a
                                    href={(p as any).linkDrive}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-400 hover:text-blue-300 underline text-xs flex items-center gap-1 break-all"
                                  >
                                    <Link2 className="w-3 h-3 shrink-0" /> Abrir carpeta del proyecto →
                                  </a>
                                  <BotonCopiar valor={(p as any).linkDrive} etiqueta="Link Drive" />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Footer */}
                  <div className="flex items-center justify-between pt-2 border-t border-[#1e3a8a]/30 mt-auto">
                    <span className="text-xs text-slate-500 break-words pr-2">{p.contratista}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <NextLink
                        href={`/cronogramas?proyecto=${p.id}`}
                        className="text-xs text-blue-400 hover:text-blue-300 underline"
                      >
                        Cronograma
                      </NextLink>
                      <button
                        onClick={(e) => { e.stopPropagation(); setProyectoComentarios(p) }}
                        className="text-slate-500 hover:text-blue-400 transition-colors"
                        title="Comentarios"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                      {tienePermiso('proyectos_agregar') && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setProyectoARenovar(p); setModalAbierto(true); }}
                          className="text-slate-500 hover:text-green-400 transition-colors"
                          title="Renovar este proyecto"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {tienePermiso('proyectos_editar') && (
                        <button
                          onClick={() => { setExpandido(p.id); iniciarEdicion(p) }}
                          className="text-slate-500 hover:text-blue-400 transition-colors"
                          title="Editar"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          onClick={() => handleEliminar(p.id, p.nombre)}
                          className="text-slate-500 hover:text-red-400 transition-colors"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* PAGINADOR */}
          {totalPaginas > 1 && (
            <div className="flex items-center justify-between bg-[#0d1526] border border-[#1e3a8a]/40 rounded-xl px-4 py-3 text-xs text-slate-400">
              <span>
                Página <strong className="text-white">{paginaSegura}</strong> de <strong className="text-white">{totalPaginas}</strong> ({proyectosFiltrados.length} proyectos)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={paginaSegura <= 1}
                  onClick={() => setPaginaActual(p => Math.max(1, p - 1))}
                  className="btn-secondary py-1 px-2.5 text-xs disabled:opacity-40"
                >
                  Anterior
                </button>
                {Array.from({ length: totalPaginas }, (_, i) => i + 1).map(num => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setPaginaActual(num)}
                    className={clsx(
                      'w-7 h-7 rounded-lg font-medium transition-colors',
                      num === paginaSegura ? 'bg-blue-600 text-white' : 'bg-[#111d35] text-slate-400 hover:text-white'
                    )}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={paginaSegura >= totalPaginas}
                  onClick={() => setPaginaActual(p => Math.min(totalPaginas, p + 1))}
                  className="btn-secondary py-1 px-2.5 text-xs disabled:opacity-40"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modales */}
      {modalAbierto && (
        <ModalNuevoProyecto
          clientes={clientes}
          proyectos={proyectos}
          proyectoA_Renovar={proyectoARenovar}
          onClose={() => { setModalAbierto(false); setProyectoARenovar(null); }}
          onSuccess={() => { setModalAbierto(false); setProyectoARenovar(null); cargar() }}
        />
      )}
      {proyectoComentarios && (
        <ModalComentarios
          proyecto={proyectoComentarios}
          onClose={() => setProyectoComentarios(null)}
        />
      )}
    </div>
  )
}
