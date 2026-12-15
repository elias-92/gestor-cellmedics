'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

export interface SignaturePadHandle {
  clear: () => void
  hasSignature: () => boolean
  toBlob: () => Promise<Blob | null>
}

export const SignaturePad = forwardRef<SignaturePadHandle>(function SignaturePad(_, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const drawingRef = useRef(false)
  const lastPosRef = useRef<{ x: number; y: number } | null>(null)
  const [hasSigned, setHasSigned] = useState(false)

  const setupCanvas = () => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const rect = container.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = rect.width * dpr
    canvas.height = rect.height * dpr
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 2.4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
  }

  useEffect(() => {
    setupCanvas()
    window.addEventListener('resize', setupCanvas)
    return () => window.removeEventListener('resize', setupCanvas)
  }, [])

  useImperativeHandle(ref, () => ({
    clear: () => {
      const canvas = canvasRef.current
      const container = containerRef.current
      if (!canvas || !container) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const rect = container.getBoundingClientRect()
      ctx.clearRect(0, 0, rect.width || 600, rect.height || 300)
      setHasSigned(false)
    },
    hasSignature: () => hasSigned,
    toBlob: () =>
      new Promise((resolve) => {
        if (!hasSigned || !canvasRef.current) return resolve(null)
        canvasRef.current.toBlob((blob) => resolve(blob), 'image/png')
      })
  }))

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drawingRef.current = true
    setHasSigned(true)
    lastPosRef.current = getPos(e)
  }

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPosRef.current) return
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    const pos = getPos(e)
    ctx.beginPath()
    ctx.moveTo(lastPosRef.current.x, lastPosRef.current.y)
    ctx.lineTo(pos.x, pos.y)
    ctx.stroke()
    lastPosRef.current = pos
  }

  const handleUp = () => {
    drawingRef.current = false
    lastPosRef.current = null
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-xs font-semibold text-slate-600">
          Firma del Cliente (en pantalla)
        </label>
        <button
          type="button"
          onClick={() => {
            const canvas = canvasRef.current
            const container = containerRef.current
            if (!canvas || !container) return
            const ctx = canvas.getContext('2d')
            if (!ctx) return
            const rect = container.getBoundingClientRect()
            ctx.clearRect(0, 0, rect.width || 600, rect.height || 300)
            setHasSigned(false)
          }}
          className="text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-2.5 py-1 rounded-lg transition cursor-pointer"
        >
          Borrar firma
        </button>
      </div>
      <div
        ref={containerRef}
        className="relative w-full h-36 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          style={{ touchAction: 'none' }}
          className="w-full h-full cursor-crosshair block select-none"
        />
        {!hasSigned && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400 font-medium">
            Firmar aquí con el dedo o el mouse
          </span>
        )}
      </div>
    </div>
  )
})
