'use client'

import { useEffect, useRef, useState } from 'react'

interface PatternLockPadProps {
  value: number[]
  onChange: (seq: number[]) => void
}

const SIZE = 210
const PAD = 38
const STEP = (SIZE - PAD * 2) / 2

const DOTS = Array.from({ length: 9 }, (_, index) => ({
  index,
  x: PAD + (index % 3) * STEP,
  y: PAD + Math.floor(index / 3) * STEP
}))

export function PatternLockPad({ value, onChange }: PatternLockPadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const seqRef = useRef<number[]>(value)
  const drawingRef = useRef(false)
  const pointerRef = useRef<{ x: number; y: number } | null>(null)
  const [, forceTick] = useState(0)

  const draw = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    if (canvas.width !== SIZE * dpr) {
      canvas.width = SIZE * dpr
      canvas.height = SIZE * dpr
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, SIZE, SIZE)

    const seq = seqRef.current

    if (seq.length > 0) {
      ctx.beginPath()
      ctx.strokeStyle = '#2563eb'
      ctx.lineWidth = 4.5
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      seq.forEach((idx, i) => {
        const d = DOTS[idx]
        if (i === 0) ctx.moveTo(d.x, d.y)
        else ctx.lineTo(d.x, d.y)
      })
      if (drawingRef.current && pointerRef.current) {
        ctx.lineTo(pointerRef.current.x, pointerRef.current.y)
      }
      ctx.stroke()
    }

    DOTS.forEach((dot) => {
      const seqIdx = seq.indexOf(dot.index)
      const active = seqIdx !== -1

      ctx.beginPath()
      ctx.arc(dot.x, dot.y, active ? 16 : 13, 0, Math.PI * 2)
      ctx.fillStyle = active ? '#dbeafe' : '#f1f5f9'
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = active ? '#2563eb' : '#cbd5e1'
      ctx.stroke()

      ctx.beginPath()
      ctx.arc(dot.x, dot.y, active ? 10 : 4.5, 0, Math.PI * 2)
      ctx.fillStyle = active ? '#2563eb' : '#64748b'
      ctx.fill()

      if (active) {
        ctx.fillStyle = '#ffffff'
        ctx.font = 'bold 11px sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(seqIdx + 1), dot.x, dot.y + 0.5)
      }
    })
  }

  useEffect(() => {
    seqRef.current = value
    draw()
  }, [value])

  const getRelPos = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((clientX - rect.left) / rect.width) * SIZE,
      y: ((clientY - rect.top) / rect.height) * SIZE
    }
  }

  const checkHit = (pos: { x: number; y: number }) => {
    const seq = [...seqRef.current]
    let changed = false

    for (const dot of DOTS) {
      const dist = Math.hypot(pos.x - dot.x, pos.y - dot.y)
      if (dist <= 22 && !seq.includes(dot.index)) {
        if (seq.length > 0) {
          const prev = seq[seq.length - 1]
          const r1 = Math.floor(prev / 3),
            c1 = prev % 3
          const r2 = Math.floor(dot.index / 3),
            c2 = dot.index % 3
          if ((r1 + r2) % 2 === 0 && (c1 + c2) % 2 === 0) {
            const mid = ((r1 + r2) / 2) * 3 + (c1 + c2) / 2
            if (!seq.includes(mid)) seq.push(mid)
          }
        }
        seq.push(dot.index)
        changed = true
      }
    }

    if (changed) {
      seqRef.current = seq
      onChange(seq)
      forceTick((t) => t + 1)
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    seqRef.current = []
    onChange([])
    drawingRef.current = true
    const pos = getRelPos(e.clientX, e.clientY)
    pointerRef.current = pos
    checkHit(pos)
    draw()
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    const pos = getRelPos(e.clientX, e.clientY)
    pointerRef.current = pos
    checkHit(pos)
    draw()
  }

  const handlePointerUp = () => {
    if (!drawingRef.current) return
    drawingRef.current = false
    pointerRef.current = null
    draw()
  }

  return (
    <div className="flex flex-col items-center bg-slate-50 p-4 rounded-2xl border border-slate-200">
      <div className="flex items-center justify-between w-full mb-2">
        <span className="text-xs font-semibold text-slate-600">
          Dibujá el patrón (dedo o mouse)
        </span>
        <button
          type="button"
          onClick={() => {
            seqRef.current = []
            onChange([])
            draw()
          }}
          className="text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-2.5 py-1 rounded-lg transition cursor-pointer"
        >
          Limpiar patrón
        </button>
      </div>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ width: SIZE, height: SIZE, touchAction: 'none' }}
        className="rounded-xl bg-white border border-slate-200 shadow-inner cursor-crosshair select-none"
      />
      <div className="mt-2 text-xs font-mono text-slate-500">
        {value.length === 0
          ? 'Sin patrón dibujado'
          : `Secuencia: ${value.map((i) => i + 1).join(' → ')}`}
      </div>
    </div>
  )
}

export function PatternSVG({ sequence }: { sequence: number[] }) {
  if (!sequence || sequence.length === 0) {
    return (
      <div className="w-28 h-28 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] text-slate-400 text-center px-2">
        Sin patrón registrado
      </div>
    )
  }

  const coords = Array.from({ length: 9 }, (_, i) => ({
    x: 22 + (i % 3) * 34,
    y: 22 + Math.floor(i / 3) * 34
  }))

  return (
    <svg
      viewBox="0 0 112 112"
      className="w-28 h-28 rounded-xl bg-white border border-slate-200 shadow-inner"
    >
      {sequence.slice(0, -1).map((fromIdx, i) => {
        const p1 = coords[fromIdx]
        const p2 = coords[sequence[i + 1]]
        if (!p1 || !p2) return null
        return (
          <line
            key={`${fromIdx}-${i}`}
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke="#2563eb"
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.85"
          />
        )
      })}
      {coords.map((pt, idx) => {
        const orderIdx = sequence.indexOf(idx)
        const active = orderIdx !== -1
        return (
          <g key={idx}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r={active ? 10 : 5}
              fill={active ? '#2563eb' : '#cbd5e1'}
            />
            {active && (
              <text
                x={pt.x}
                y={pt.y + 3.5}
                textAnchor="middle"
                fill="#ffffff"
                fontSize="9"
                fontWeight="700"
              >
                {orderIdx + 1}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
