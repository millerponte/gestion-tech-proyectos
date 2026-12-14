'use client'

import { useState } from 'react'
import { actualizarEntregable, obtenerTodosUsuarios, marcarHitoRealizado } from '@/lib/db'
import type { Entregable } from '@/types'
import { dispararConfetiSutil } from '@/components/TemporadasYConfeti'
import { X, Paperclip, Mail, Check, Copy } from 'lucide-react'
import toast from 'react-hot-toast'
import clsx from 'clsx'

interface Props {
  entregable: Entregable
  onClose: () => void
  onSuccess: () => void
  esReenvio?: boolean
}

const ROLES_NOTIFICACION = [
  { key: 'soc',            label: 'SOC' },
  { key: 'preventa',       label: 'Pre Venta' },
  { key: 'administracion', label: 'Administración' },
  { key: 'legal',          label: 'Legal' },
  { key: 'gerente',        label: 'Gerente' },
  { key: 'admin',          label: 'Admin' },
]

function CopiarDato({ valor, etiqueta }: { valor?: string; etiqueta: string }) {
  const [copiado, setCopiado] = useState(false)
  if (!valor) return null

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        navigator.clipboard.writeText(valor)
        setCopiado(true)
        toast.success(`${etiqueta} copiado`, { duration: 1400 })
        setTimeout(() => setCopiado(false), 1400)
      }}
      title={`Copiar ${etiqueta}`}
      className="inline-flex items-center justify-center p-1 rounded text-slate-400 hover:text-cyan-300 hover:bg-slate-800/70 transition-colors shrink-0"
    >
      {copiado ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
    </button>
  )
}

export default function ModalExpediente({ entregable, onClose, onSuccess, esReenvio = false }: Props) {
  const [expediente, setExpediente] = useState(entregable.expediente || '')
  const [notificar, setNotificar] = useState(true)
  const [rolesSeleccionados, setRolesSeleccionados] = useState<string[]>(
    ROLES_NOTIFICACION.map(r => r.key)
  )
  const [loading, setLoading] = useState(false)

  const toggleRol = (key: string) => {
    setRolesSeleccionados(prev =>
      prev.includes(key) ? prev.filter(r => r !== key) : [...prev, key]
    )
  }

  const handleGuardar = async () => {
    if (!esReenvio && !expediente.trim()) {
      toast.error('Ingresa el número de expediente')
      return
    }
    setLoading(true)
    try {
      if (!esReenvio) {
        await actualizarEntregable(entregable.id, {
          expediente: expediente.trim(),
          estado: 'completo',
        })
        const todosHitoIds = (entregable as any).hitoIds?.length > 0
          ? (entregable as any).hitoIds
          : entregable.hitoId ? [entregable.hitoId] : []
        for (const hId of todosHitoIds) {
          await marcarHitoRealizado(hId, entregable.fecha)
        }
        dispararConfetiSutil()
      }

      if (notificar && rolesSeleccionados.length > 0) {
        try {
          const usuarios = await obtenerTodosUsuarios()
          const correos = usuarios
            .filter(u => rolesSeleccionados.includes(u.rol))
            .map(u => u.correo)
            .filter(Boolean)

          if (correos.length > 0) {
            await fetch('/api/notificar-expediente', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                correos,
                numeroDocumento: entregable.numeroDocumento,
                asunto: entregable.asunto,
                cliente: entregable.clienteNombre,
                proyecto: entregable.proyectoNombre,
                solucion: entregable.solucion,
                numeroContrato: entregable.numeroContrato,
                empresa: entregable.empresa,
                expediente,
                responsable: entregable.responsableNombre,
                fecha: entregable.fecha.split('-').reverse().join('/'),
                esReenvio: esReenvio || false,
              }),
            })
            toast.success(`${esReenvio ? 'Correo reenviado' : 'Expediente guardado y notificado'} a ${correos.length} usuario(s)`)
          } else {
            toast.success(esReenvio ? 'Sin destinatarios para los roles seleccionados' : 'Expediente guardado')
          }
        } catch {
          toast.success(esReenvio ? 'Error al reenviar correo' : 'Expediente guardado (correo no enviado)')
        }
      } else {
        toast.success(esReenvio ? 'Sin notificación' : 'Expediente guardado sin notificación')
      }

      onSuccess()
    } catch {
      toast.error('Error al guardar')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box max-w-md">
        <div className="flex items-center justify-between p-6 border-b border-[#1e3a8a]/50">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-amber-600/20 rounded-lg flex items-center justify-center">
              <Paperclip className="w-4 h-4 text-amber-400" />
            </div>
            <h2 className="font-display font-semibold text-white">
              {esReenvio ? 'Reenviar notificación' : 'Agregar Expediente'}
            </h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-[#0d1526] border border-[#1e3a8a]/40 rounded-lg p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-slate-400 break-all">
                Documento: <span className="text-cyan-400 font-mono">{entregable.numeroDocumento}</span>
              </p>
              <CopiarDato valor={entregable.numeroDocumento} etiqueta="N° Documento" />
            </div>
            <div className="flex items-start justify-between gap-2">
              <p className="text-slate-400 break-words">
                Asunto: <span className="text-slate-200">{entregable.asunto}</span>
              </p>
              <CopiarDato valor={entregable.asunto} etiqueta="Asunto" />
            </div>
            <div className="flex items-start justify-between gap-2">
              <p className="text-slate-400 break-words">
                Cliente: <span className="text-slate-200">{entregable.clienteNombre}</span>
              </p>
              <CopiarDato valor={entregable.clienteNombre} etiqueta="Cliente" />
            </div>
          </div>

          {!esReenvio && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="label mb-0">Número / Referencia del expediente *</label>
                <CopiarDato valor={expediente} etiqueta="Expediente" />
              </div>
              <input
                className="input-field"
                placeholder="Ej: EXP-2026-001234"
                value={expediente}
                onChange={e => setExpediente(e.target.value)}
                autoFocus
              />
            </div>
          )}

          {/* Toggle notificar */}
          <div
            onClick={() => setNotificar(!notificar)}
            className={clsx(
              'flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all',
              notificar ? 'bg-blue-900/20 border-blue-700/50' : 'bg-[#0d1526] border-[#1e3a8a]/40'
            )}>
            <div className={clsx(
              'w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0',
              notificar ? 'bg-blue-600 border-blue-500' : 'border-slate-600'
            )}>
              {notificar && <span className="text-white text-xs">✓</span>}
            </div>
            <div>
              <p className="text-sm text-slate-200 flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-blue-400" />
                Notificar por correo
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Elige a qué roles enviar la notificación</p>
            </div>
          </div>

          {/* Selección de roles */}
          {notificar && (
            <div className="space-y-2">
              <p className="text-xs text-slate-400 font-medium">Enviar a:</p>
              <div className="grid grid-cols-2 gap-2">
                {ROLES_NOTIFICACION.map(r => {
                  const sel = rolesSeleccionados.includes(r.key)
                  return (
                    <button key={r.key} type="button" onClick={() => toggleRol(r.key)}
                      className={clsx(
                        'flex items-center gap-2 px-3 py-2 rounded-lg border text-xs transition-all',
                        sel ? 'bg-blue-600/20 border-blue-500/60 text-blue-300' : 'bg-[#0d1526] border-[#1e3a8a]/40 text-slate-400'
                      )}>
                      <div className={clsx(
                        'w-3.5 h-3.5 rounded border flex-shrink-0 flex items-center justify-center',
                        sel ? 'bg-blue-600 border-blue-500' : 'border-slate-600'
                      )}>
                        {sel && <Check className="w-2.5 h-2.5 text-white" />}
                      </div>
                      {r.label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {!esReenvio && (
            <p className="text-xs text-slate-500">
              Al guardar, el entregable pasará de <span className="text-amber-400">Reservado</span> a <span className="text-green-400">Completo</span>.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-3 px-6 pb-6">
          <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
          <button type="button" onClick={handleGuardar} disabled={loading} className="btn-primary">
            {loading
              ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : <><Paperclip className="w-4 h-4" /> {esReenvio ? 'Reenviar correo' : notificar ? 'Guardar y notificar' : 'Guardar sin notificar'}</>}
          </button>
        </div>
      </div>
    </div>
  )
}
