'use client'

import { useState } from 'react'
import { X, Copy, Check, Package } from 'lucide-react'
import type { Orden } from '@/types/database'
import { formatARS } from '@/lib/pricing'

interface PartsShoppingModalProps {
  orders: Orden[]
  onClose: () => void
  onSelectOrder: (order: Orden) => void
}

export function PartsShoppingModal({ orders, onClose, onSelectOrder }: PartsShoppingModalProps) {
  const [copied, setCopied] = useState(false)
  const waiting = orders.filter((o) => o.estado === 'Esperando repuesto')
  const totalCost = waiting.reduce((sum, o) => sum + (Number(o.costo_repuesto) || 0), 0)

  const handleCopy = async () => {
    if (waiting.length === 0) return
    const today = new Date().toLocaleDateString('es-AR')
    const text = [
      `📦 *PEDIDO DE REPUESTOS - CELLMEDICS (${today})*`,
      ...waiting.map(
        (o) =>
          `• [Orden #${o.numero_orden}] ${o.repuesto_desc || 'Sin detalle'} (${o.marca} ${o.modelo}) — Prov: ${o.proveedor || '-'} — Est: ${formatARS(o.costo_repuesto)}`
      )
    ].join('\n')

    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback silencioso
    }
  }

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[88vh] flex flex-col">
        <div className="bg-purple-900 text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <Package className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-bold text-base">Lista de Repuestos a Comprar</h3>
              <p className="text-xs text-purple-200">
                Órdenes en estado &quot;Esperando repuesto&quot;
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 flex-1">
          {waiting.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <div className="text-3xl mb-2">🎉</div>
              <p className="font-bold text-slate-800">No hay repuestos pendientes de compra</p>
              <p className="text-xs mt-1">
                Cuando pases una orden a &quot;Esperando repuesto&quot;, aparecerá aquí.
              </p>
            </div>
          ) : (
            waiting.map((o) => (
              <div
                key={o.id}
                onClick={() => {
                  onClose()
                  onSelectOrder(o)
                }}
                className="p-4 rounded-2xl border border-purple-200 bg-purple-50/40 hover:bg-purple-50 transition cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs bg-purple-700 text-white px-2 py-0.5 rounded-md">
                      #{o.numero_orden}
                    </span>
                    <span className="font-bold text-sm text-slate-900">
                      {o.repuesto_desc || 'Repuesto sin especificar'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    Equipo:{' '}
                    <strong>
                      {o.marca} {o.modelo}
                    </strong>{' '}
                    • Cliente: {o.clientes?.nombre}
                  </div>
                  <div className="text-xs text-purple-800 font-medium">
                    🏢 Proveedor: {o.proveedor || 'Sin asignar'}
                  </div>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <span className="text-[10px] uppercase text-slate-400 font-semibold block">
                    Costo estimado
                  </span>
                  <span className="font-mono font-extrabold text-base text-purple-900">
                    {formatARS(o.costo_repuesto)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <span className="text-xs text-slate-500 font-semibold block">
              Inversión estimada en repuestos
            </span>
            <span className="font-mono font-extrabold text-lg text-purple-800">
              {formatARS(totalCost)}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            disabled={waiting.length === 0}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                Lista copiada
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                Copiar lista para mayorista
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
