'use client'

import { useState } from 'react'
import { X, Copy, Check, MessageCircle } from 'lucide-react'
import type { Configuracion, Orden } from '@/types/database'
import { cleanWhatsAppPhone, formatARS } from '@/lib/pricing'
import { buildWhatsAppOrderMessage, formatDateAR } from '@/lib/taller'

interface OrderReceiptModalProps {
  order: Orden
  config: Configuracion
  onClose: () => void
}

export function OrderReceiptModal({ order, config, onClose }: OrderReceiptModalProps) {
  const [waMessage, setWaMessage] = useState(() => buildWhatsAppOrderMessage(order, config))
  const [copied, setCopied] = useState(false)

  const cliente = order.clientes
  const saldo = order.pago_total
    ? 0
    : Math.max(0, (Number(order.presupuesto) || 0) - (Number(order.sena) || 0))
  const waPhone = cleanWhatsAppPhone(cliente?.telefono || '')
  const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(waMessage)}`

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
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-emerald-700 text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
              <MessageCircle className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-bold text-base">
                Comprobante Orden #{order.numero_orden} — WhatsApp
              </h3>
              <p className="text-xs text-emerald-100">
                Patrón y PIN ocultos automáticamente por seguridad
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

        {/* Cuerpo */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1 bg-slate-100">
          {/* Comprobante Visual */}
          <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-5 sm:p-6 space-y-4 text-slate-800">
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
              <div>
                <div className="font-extrabold text-xl tracking-tight text-slate-950">
                  {config.local_nombre}
                </div>
                <div className="text-[11px] text-slate-500 font-medium">
                  Servicio Técnico Especializado &amp; Accesorios
                </div>
                {config.local_direccion && (
                  <div className="text-[10px] text-slate-400 mt-0.5">{config.local_direccion}</div>
                )}
              </div>
              <div className="text-right">
                <div className="font-mono font-extrabold text-base text-blue-700">
                  ORDEN #{order.numero_orden}
                </div>
                <div className="text-[11px] text-slate-500">
                  Recepción: {formatDateAR(order.fecha_recepcion)}
                </div>
                {order.fecha_retiro && (
                  <div className="text-[11px] text-emerald-700 font-semibold">
                    Retiro: {formatDateAR(order.fecha_retiro)}
                  </div>
                )}
              </div>
            </div>

            {/* Cliente y Equipo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="space-y-1">
                <div>
                  <span className="text-slate-400 font-semibold">Cliente:</span>{' '}
                  <strong className="text-slate-900">{cliente?.nombre || 'Sin datos'}</strong>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold">Teléfono:</span>{' '}
                  <span className="font-mono">{cliente?.telefono || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold">DNI:</span>{' '}
                  <span className="font-mono">{cliente?.dni || 'No informado'}</span>
                </div>
              </div>
              <div className="space-y-1">
                <div>
                  <span className="text-slate-400 font-semibold">Equipo:</span>{' '}
                  <strong className="text-slate-900">
                    {order.marca} {order.modelo}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold">Accesorios:</span>{' '}
                  {order.accesorios?.length ? order.accesorios.join(', ') : 'Ninguno'}
                </div>
                <div>
                  <span className="text-slate-400 font-semibold">Patrón / PIN:</span>{' '}
                  <span className="font-mono bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded font-bold">
                    **** (Uso interno taller)
                  </span>
                </div>
              </div>
            </div>

            {/* Diagnóstico y Estado Físico */}
            <div className="text-xs space-y-2">
              <div>
                <span className="font-bold text-slate-700">Diagnóstico / Falla: </span>
                <span className="text-slate-600">{order.diagnostico}</span>
              </div>
              {order.estado_fisico && (
                <div>
                  <span className="font-bold text-slate-700">Estado físico declarado: </span>
                  <span className="text-slate-600">{order.estado_fisico}</span>
                </div>
              )}
            </div>

            {/* Totales */}
            <div className="grid grid-cols-3 gap-2 bg-slate-900 text-white p-3 rounded-xl text-center">
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Presupuesto</span>
                <span className="font-mono font-bold text-sm">
                  {Number(order.presupuesto) > 0 ? formatARS(order.presupuesto) : 'A confirmar'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Seña / Diag.</span>
                <span className="font-mono font-bold text-sm text-emerald-400">
                  {formatARS(order.sena)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Saldo</span>
                <span className="font-mono font-extrabold text-sm text-amber-300">
                  {order.pago_total ? 'SALDADO' : formatARS(saldo)}
                </span>
              </div>
            </div>

            {/* Condiciones del Servicio */}
            <div className="border-t border-slate-200 pt-3">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                Condiciones del Servicio
              </div>
              <p className="text-[10px] leading-relaxed text-slate-600 text-justify">
                {config.condiciones_servicio}
              </p>
            </div>

            {/* Firmas */}
            <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-200 text-center text-[11px]">
              <div>
                <div className="h-14 flex items-center justify-center border-b border-slate-300 mb-1">
                  {order.firma_cliente_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={order.firma_cliente_url}
                      alt="Firma cliente"
                      className="max-h-14 object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400 italic">
                      Conformidad por WhatsApp / Mostrador
                    </span>
                  )}
                </div>
                <div className="font-bold text-slate-700">Firma Cliente</div>
                <div className="text-[10px] text-slate-500">
                  {cliente?.nombre} {cliente?.dni ? `• DNI ${cliente.dni}` : ''}
                </div>
              </div>
              <div>
                <div className="h-14 flex items-center justify-center border-b border-slate-300 mb-1">
                  <span className="font-serif italic text-slate-600 text-sm">
                    {order.tecnico_nombre_snapshot?.split(' - ')[0] || 'Técnico'}
                  </span>
                </div>
                <div className="font-bold text-slate-700">Firma Técnico</div>
                <div className="text-[10px] text-slate-500">
                  {order.tecnico_nombre_snapshot || 'CELLMEDICS'}
                </div>
              </div>
            </div>

            <p className="text-[10px] font-bold text-center text-slate-500 pt-1">
              NOTA: FIRMANDO ESTE FORMULARIO, USTED NOS DA SU CONFORMIDAD Y ACEPTA NUESTROS TÉRMINOS
              Y CONDICIONES.
            </p>
          </div>

          {/* Mensaje Prearmado de WhatsApp */}
          <div className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-emerald-900">
                Mensaje prearmado ({order.estado})
              </label>
              <span className="text-[11px] font-mono text-slate-500">
                WhatsApp: {cliente?.telefono || 'Sin teléfono'}
              </span>
            </div>
            <textarea
              rows={4}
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
                Abrir en WhatsApp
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
                    Copiar mensaje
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
