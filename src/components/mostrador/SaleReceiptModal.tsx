'use client'

import { useState } from 'react'
import { X, MessageCircle, Copy, Check, FileText } from 'lucide-react'
import type { Configuracion } from '@/types/database'
import { cleanWhatsAppPhone, formatARS } from '@/lib/pricing'

export interface CompletedSaleSummary {
  numeroVenta: number
  fecha: string
  items: { nombre: string; qty: number; precio: number }[]
  subtotal: number
  ajusteLabel: string
  montoAjuste: number
  totalFinal: number
}

interface SaleReceiptModalProps {
  sale: CompletedSaleSummary
  config: Configuracion
  onClose: () => void
}

export function SaleReceiptModal({ sale, config, onClose }: SaleReceiptModalProps) {
  const localNombre = config.local_nombre || 'CELLMEDICS'

  const defaultMessage = [
    `¡Hola! Gracias por tu compra en *${localNombre}* (${sale.fecha}) — Venta *#${sale.numeroVenta}*.`,
    '',
    '*Detalle:*',
    ...sale.items.map((i) => `• ${i.qty}x ${i.nombre} (${formatARS(i.precio * i.qty)})`),
    '',
    `• Subtotal lista: ${formatARS(sale.subtotal)}`,
    sale.montoAjuste !== 0
      ? `• ${sale.ajusteLabel}: ${sale.montoAjuste > 0 ? '+' : ''}${formatARS(sale.montoAjuste)}`
      : `• Medio de pago: ${sale.ajusteLabel}`,
    `• *TOTAL ABONADO: ${formatARS(sale.totalFinal)}*`,
    '',
    '¡Cualquier consulta escribinos!'
  ].join('\n')

  const [phone, setPhone] = useState('')
  const [waMessage, setWaMessage] = useState(defaultMessage)
  const [copied, setCopied] = useState(false)

  const waUrl = `https://wa.me/${cleanWhatsAppPhone(phone)}?text=${encodeURIComponent(waMessage)}`

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(waMessage)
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
      className="fixed inset-0 z-60 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-emerald-700 text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
              <MessageCircle className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-bold text-base">Comprobante Venta #{sale.numeroVenta}</h3>
              <p className="text-xs text-emerald-100">
                Stock descontado e ingreso registrado en caja
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cuerpo */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1 bg-slate-100">
          {/* Ticket Visual */}
          <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
              <div>
                <div className="font-extrabold text-lg text-slate-950">{localNombre}</div>
                <div className="text-xs text-slate-500">Comprobante interno de venta</div>
              </div>
              <div className="text-right">
                <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-lg">
                  VENTA #{sale.numeroVenta}
                </span>
                <div className="text-[11px] text-slate-400 mt-1">{sale.fecha}</div>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {sale.items.map((item, idx) => (
                <div
                  key={`${item.nombre}-${idx}`}
                  className="flex justify-between py-1 border-b border-slate-100"
                >
                  <span className="font-medium text-slate-700">
                    {item.qty}x {item.nombre}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatARS(item.precio * item.qty)}
                  </span>
                </div>
              ))}
            </div>

            <div className="bg-slate-900 text-white rounded-xl p-3.5 space-y-1 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>Subtotal (Lista)</span>
                <span className="font-mono">{formatARS(sale.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>{sale.ajusteLabel}</span>
                <span className="font-mono">
                  {sale.montoAjuste > 0 ? '+' : ''}
                  {formatARS(sale.montoAjuste)}
                </span>
              </div>
              <div className="flex justify-between text-base font-extrabold pt-2 border-t border-slate-700 text-emerald-400">
                <span>TOTAL ABONADO</span>
                <span className="font-mono">{formatARS(sale.totalFinal)}</span>
              </div>
            </div>

            {/* Botón informativo Fase 2 ARCA */}
            <button
              type="button"
              disabled
              className="w-full py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-500 text-xs font-semibold flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <FileText className="w-4 h-4 text-slate-400" />
              Emitir Factura Electrónica ARCA
              <span className="bg-blue-100 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                Fase 2
              </span>
            </button>
          </div>

          {/* Envío por WhatsApp */}
          <div className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-3">
            <div>
              <label className="block text-xs font-bold text-emerald-900 mb-1">
                Teléfono del cliente (opcional para abrir chat directo)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej: 341 555-1234"
                className="w-full px-3 py-2 bg-slate-50 border text-slate-800 border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <textarea
              rows={5}
              value={waMessage}
              onChange={(e) => setWaMessage(e.target.value)}
              className="w-full p-3 bg-emerald-50/40 border border-emerald-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <div className="flex flex-col sm:flex-row gap-2.5">
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm text-center shadow-sm transition flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                Enviar por WhatsApp
              </a>
              <button
                type="button"
                onClick={handleCopy}
                className="px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copiar ticket
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
