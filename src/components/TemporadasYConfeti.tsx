'use client'

import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX, Sparkles } from 'lucide-react'

type Temporada = 'navidad' | 'anio_nuevo' | 'verano' | 'ninguna'

export function obtenerTemporadaActual(fecha = new Date()): Temporada {
  const mes = fecha.getMonth() + 1 // 1..12
  const dia = fecha.getDate() // 1..31

  // Navidad: hasta el 25 de diciembre (se desactiva el 26 de diciembre)
  if (mes === 12 && dia <= 25) return 'navidad'

  // Año Nuevo: 26 de diciembre al 1 de enero (se desactiva el 2 de enero)
  if ((mes === 12 && dia >= 26) || (mes === 1 && dia === 1)) return 'anio_nuevo'

  // Verano / Vacaciones: 2 de enero al 28 de febrero (se desactiva el 1 de marzo)
  if ((mes === 1 && dia >= 2) || mes === 2) return 'verano'

  return 'ninguna'
}

export function dispararConfetiSutil() {
  if (typeof window === 'undefined') return
  const colores = ['#38bdf8', '#4ade80', '#facc15', '#f472b6', '#a78bfa']
  const contenedor = document.createElement('div')
  contenedor.style.cssText =
    'position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden;'
  document.body.appendChild(contenedor)

  for (let i = 0; i < 36; i++) {
    const pieza = document.createElement('span')
    const left = Math.random() * 100
    const delay = Math.random() * 250
    const duracion = 1100 + Math.random() * 700
    const tamano = 6 + Math.random() * 5
    const color = colores[i % colores.length]
    const rotacion = Math.random() * 360

    pieza.style.cssText = `
      position:absolute;
      top:-14px;
      left:${left}%;
      width:${tamano}px;
      height:${tamano * 0.6}px;
      background:${color};
      border-radius:2px;
      opacity:0.85;
      transform:rotate(${rotacion}deg);
      transition:transform ${duracion}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${duracion}ms ease-out;
    `
    contenedor.appendChild(pieza)

    requestAnimationFrame(() => {
      setTimeout(() => {
        pieza.style.transform = `translateY(${window.innerHeight * 0.75}px) rotate(${rotacion + 240}deg)`
        pieza.style.opacity = '0'
      }, delay)
    })
  }

  setTimeout(() => {
    contenedor.remove()
  }, 2200)
}

const NOTAS_VILLANCICO = [
  { freq: 659.25, dur: 0.25 }, // E5
  { freq: 659.25, dur: 0.25 }, // E5
  { freq: 659.25, dur: 0.5 },  // E5
  { freq: 659.25, dur: 0.25 }, // E5
  { freq: 659.25, dur: 0.25 }, // E5
  { freq: 659.25, dur: 0.5 },  // E5
  { freq: 659.25, dur: 0.25 }, // E5
  { freq: 783.99, dur: 0.25 }, // G5
  { freq: 523.25, dur: 0.35 }, // C5
  { freq: 587.33, dur: 0.15 }, // D5
  { freq: 659.25, dur: 0.6 },  // E5
]

export default function TemporadasYConfeti() {
  const [temporada, setTemporada] = useState<Temporada>('ninguna')
  const [musicaActiva, setMusicaActiva] = useState<boolean>(true)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const timerRef = useRef<NodeJS.Timeout | null>(null)
  const indiceNotaRef = useRef<number>(0)

  useEffect(() => {
    setTemporada(obtenerTemporadaActual(new Date()))
    const guardada = localStorage.getItem('gesttech_villancico_activo')
    if (guardada !== null) {
      setMusicaActiva(guardada === 'true')
    }
  }, [])

  const detenerAudio = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
  }

  const reproducirSiguienteNota = () => {
    if (temporada !== 'navidad' || !musicaActiva) return

    try {
      if (!audioCtxRef.current) {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
        audioCtxRef.current = new AudioContextClass()
      }
      const ctx = audioCtxRef.current
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {})
      }

      const nota = NOTAS_VILLANCICO[indiceNotaRef.current % NOTAS_VILLANCICO.length]
      indiceNotaRef.current += 1

      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(nota.freq, ctx.currentTime)

      // Volumen muy suave para no molestar
      gain.gain.setValueAtTime(0.001, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.025, ctx.currentTime + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + nota.dur)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + nota.dur + 0.02)

      timerRef.current = setTimeout(reproducirSiguienteNota, nota.dur * 1000 + 80)
    } catch {
      // Ignorar si el navegador bloquea el audio antes de interacción
    }
  }

  useEffect(() => {
    detenerAudio()
    if (temporada === 'navidad' && musicaActiva) {
      reproducirSiguienteNota()
    }
    return () => detenerAudio()
  }, [temporada, musicaActiva])

  const alternarMusica = () => {
    const siguiente = !musicaActiva
    setMusicaActiva(siguiente)
    localStorage.setItem('gesttech_villancico_activo', String(siguiente))
  }

  if (temporada === 'ninguna') return null

  return (
    <>
      <style>{`
        @keyframes flotarSuave {
          0% { transform: translateY(-10px) translateX(0px); opacity: 0.25; }
          50% { transform: translateY(10px) translateX(8px); opacity: 0.45; }
          100% { transform: translateY(-10px) translateX(0px); opacity: 0.25; }
        }
        .decoracion-sutil {
          animation: flotarSuave 6s ease-in-out infinite;
          pointer-events: none;
          user-select: none;
        }
      `}</style>

      {/* Elementos decorativos discretos que no tapan contenido */}
      {temporada === 'navidad' && (
        <div className="fixed inset-0 pointer-events-none z-20 overflow-hidden">
          <span className="decoracion-sutil fixed top-16 right-28 text-lg" style={{ animationDelay: '0s' }}>
            🎅
          </span>
          <span className="decoracion-sutil fixed top-36 left-10 text-sm" style={{ animationDelay: '1.5s' }}>
            ❄️
          </span>
          <span className="decoracion-sutil fixed bottom-16 right-12 text-sm" style={{ animationDelay: '3s' }}>
            ❄️
          </span>
        </div>
      )}

      {temporada === 'anio_nuevo' && (
        <div className="fixed inset-0 pointer-events-none z-20 overflow-hidden">
          <span className="decoracion-sutil fixed top-16 right-28 text-base" style={{ animationDelay: '0.5s' }}>
            ✨
          </span>
          <span className="decoracion-sutil fixed bottom-16 right-14 text-base" style={{ animationDelay: '2s' }}>
            🥂
          </span>
        </div>
      )}

      {temporada === 'verano' && (
        <div className="fixed inset-0 pointer-events-none z-20 overflow-hidden">
          <span className="decoracion-sutil fixed top-16 right-28 text-base" style={{ animationDelay: '0.8s' }}>
            ☀️
          </span>
          <span className="decoracion-sutil fixed bottom-16 right-14 text-base" style={{ animationDelay: '2.4s' }}>
            🌴
          </span>
        </div>
      )}

      {/* Control discreto para cada usuario (villancico en Navidad o indicador de temporada) */}
      <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 bg-[#0d1526]/90 border border-[#1e3a8a]/60 backdrop-blur-md px-3 py-1.5 rounded-full text-xs text-slate-300 shadow-lg">
        {temporada === 'navidad' ? (
          <button
            type="button"
            onClick={alternarMusica}
            className="flex items-center gap-1.5 hover:text-white transition-colors"
            title={musicaActiva ? 'Silenciar villancico' : 'Activar villancico'}
          >
            {musicaActiva ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Villancico ON</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                <span>Villancico OFF</span>
              </>
            )}
          </button>
        ) : (
          <span className="flex items-center gap-1.5 text-slate-300">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>{temporada === 'anio_nuevo' ? 'Modo Año Nuevo' : 'Modo Verano'}</span>
          </span>
        )}
      </div>
    </>
  )
}
