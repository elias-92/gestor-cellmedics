'use client'

import { useState } from 'react'
import { X, MessageCircle, Save, Loader2, Eye, EyeOff } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Configuracion, EstadoOrden, MedioPago, Orden } from '@/types/database'
import { calcPaymentAdjustment, formatARS } from '@/lib/pricing'
import { formatDateAR, getOrderAlert, STATUS_LIST } from '@/lib/taller'
import { PatternSVG } from './PatternLockPad'
import { generateWarrantyPDF } from '@/lib/generateWarrantyPDF'

interface OrderDetailModalProps {
  order: Orden
  config: Configuracion
  onClose: () => void
  onUpdated: () => void
  onOpenReceipt: (order: Orden) => void
}

export function OrderDetailModal({
  order: initialOrder,
  config,
  onClose,
  onUpdated,
  onOpenReceipt
}: OrderDetailModalProps) {
  const supabase = createClient()
  const [order, setOrder] = useState<Orden>(initialOrder)
  const [showPin, setShowPin] = useState(false)

  // Campos editables de taller
  const [repuesto, setRepuesto] = useState(order.repuesto_desc || '')
  const [proveedor, setProveedor] = useState(order.proveedor || '')
  const [costoRepuesto, setCostoRepuesto] = useState(String(order.costo_repuesto || 0))
  const [presupuesto, setPresupuesto] = useState(String(order.presupuesto || 0))

  // Cobro final
  const [medioPago, setMedioPago] = useState<MedioPago>(order.medio_pago_final || 'efectivo')
  const [saving, setSaving] = useState(false)
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null)

  const presupuestoNum = Math.max(0, Number(presupuesto) || 0)
  const costoNum = Math.max(0, Number(costoRepuesto) || 0)
  const gananciaNeta = presupuestoNum - costoNum
  const saldoBase = order.pago_total ? 0 : Math.max(0, presupuestoNum - (Number(order.sena) || 0))
  const adj = calcPaymentAdjustment(saldoBase, medioPago, config, 'reparacion')
  const alertObj = getOrderAlert(order, config)

  const flashMsg = (msg: string) => {
    setStatusFeedback(msg)
    setTimeout(() => setStatusFeedback(null), 2500)
  }

  const handleStatusChange = async (newStatus: EstadoOrden) => {
    setSaving(true)
    const { data, error } = await supabase
      .from('ordenes')
      .update({ estado: newStatus })
      .eq('id', order.id)
      .select('*, clientes(*)')
      .single()

    setSaving(false)
    if (!error && data) {
      setOrder(data as Orden)
      onUpdated()
      flashMsg(`Estado actualizado a "${newStatus}"`)
    }
  }

  const handleSaveWorkshop = async () => {
    setSaving(true)
    const { data, error } = await supabase
      .from('ordenes')
      .update({
        repuesto_desc: repuesto.trim(),
        proveedor: proveedor.trim(),
        costo_repuesto: costoNum,
        presupuesto: presupuestoNum
      })
      .eq('id', order.id)
      .select('*, clientes(*)')
      .single()

    setSaving(false)
    if (!error && data) {
      setOrder(data as Orden)
      onUpdated()
      flashMsg('Datos de taller y presupuesto guardados')
    }
  }

  const handleCollectAndDeliver = async () => {
    setSaving(true)
    try {
      const { data, error } = await supabase
        .from('ordenes')
        .update({
          estado: 'Entregado',
          pago_total: true,
          presupuesto: presupuestoNum,
          repuesto_desc: repuesto.trim(),
          proveedor: proveedor.trim(),
          costo_repuesto: costoNum,
          medio_pago_final: medioPago,
          monto_cobrado_final: adj.final,
          fecha_retiro: new Date().toISOString()
        })
        .eq('id', order.id)
        .select('*, clientes(*)')
        .single()

      if (error) throw error

      if (adj.final > 0) {
        const {
          data: { user }
        } = await supabase.auth.getUser()

        await supabase.from('movimientos_caja').insert({
          tipo: 'ingreso',
          categoria: 'reparacion_saldo',
          concepto: `Cobro saldo Orden #${order.numero_orden} (${order.marca} ${order.modelo})`,
          monto: adj.final,
          medio_pago: medioPago,
          orden_id: order.id,
          usuario_id: user?.id || null
        })
      }

      setOrder(data as Orden)
      onUpdated()
      generateWarrantyPDF({
        numeroOrden: order.numero_orden,
        clienteNombre: data.clientes?.nombre || order.clientes?.nombre || 'Cliente',
        clienteDni: data.clientes?.dni || order.clientes?.dni || undefined,
        equipoMarca: order.marca,
        equipoModelo: order.modelo,
        repuestoDesc: repuesto.trim(),
        fechaEntrega: formatDateAR(new Date().toISOString()), // O data.fecha_retiro
      })
      flashMsg(`Cobro de ${formatARS(adj.final)} registrado y equipo entregado`)
    } finally {
      setSaving(false)
    }
  }

  const cliente = order.clientes

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-[#0a1628] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-mono font-bold text-base bg-blue-600 px-2.5 py-1 rounded-lg">
              #{order.numero_orden}
            </span>
            <div>
              <h3 className="font-bold text-base leading-tight">
                {order.marca} {order.modelo}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Recepción: {formatDateAR(order.fecha_recepcion)}
                {order.fecha_retiro
                  ? ` • Retiro: ${formatDateAR(order.fecha_retiro)}`
                  : ' • En curso'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {statusFeedback && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-4 py-2.5 rounded-xl">
              ✅ {statusFeedback}
            </div>
          )}

          {/* Barra Estado + WhatsApp */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
            <div className="flex items-center gap-2.5 flex-1">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 shrink-0">
                Estado:
              </label>
              <select
                value={order.estado}
                disabled={saving}
                onChange={(e) => handleStatusChange(e.target.value as EstadoOrden)}
                className="flex-1 sm:max-w-xs px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {STATUS_LIST.map((st) => (
                  <option
                    key={st}
                    value={st}
                  >
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => onOpenReceipt(order)}
              className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              Comprobante &amp; WhatsApp
            </button>
          </div>

          {alertObj && (
            <div
              className={`text-xs font-bold px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 ${alertObj.badgeClass}`}
            >
              <span>{alertObj.text}</span>
              <button
                type="button"
                onClick={() => onOpenReceipt(order)}
                className="underline font-extrabold shrink-0 cursor-pointer"
              >
                Avisar por WhatsApp
              </button>
            </div>
          )}

          {/* Cliente + Desbloqueo */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-[11px] uppercase font-semibold text-slate-400 block">
                    Cliente
                  </span>
                  <span className="font-bold text-slate-900">{cliente?.nombre || 'Sin datos'}</span>
                  <div className="text-xs text-slate-500 font-mono">
                    {cliente?.telefono} {cliente?.dni ? `• DNI ${cliente.dni}` : ''}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] uppercase font-semibold text-slate-400 block">
                    Técnico que recibió
                  </span>
                  <span className="font-semibold text-slate-800 text-xs">
                    {order.tecnico_nombre_snapshot || 'CELLMEDICS'}
                  </span>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[11px] uppercase font-semibold text-slate-400 block mb-1">
                  Diagnóstico / Falla reportada
                </span>
                <p className="text-xs text-slate-700 leading-relaxed">{order.diagnostico}</p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[11px] uppercase font-semibold text-slate-400 block mb-1">
                  Estado físico al ingreso
                </span>
                <p className="text-xs text-slate-600">
                  {order.estado_fisico || 'Sin observaciones registradas.'}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[11px] uppercase font-semibold text-slate-400 block mb-1.5">
                  Accesorios recibidos
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {order.accesorios?.length ? (
                    order.accesorios.map((acc) => (
                      <span
                        key={acc}
                        className="text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-1 rounded-lg"
                      >
                        {acc}
                        {acc === 'Tipo batería' && order.tipo_bateria_detalle
                          ? `: ${order.tipo_bateria_detalle}`
                          : ''}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400 italic">
                      Sin accesorios adicionales
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Desbloqueo */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col items-center justify-between gap-3">
              <div className="text-center">
                <span className="text-[11px] uppercase font-bold tracking-wider text-slate-500 block">
                  Desbloqueo (Taller)
                </span>
                <span className="text-[10px] text-amber-700 font-medium">
                  Oculto en comprobante
                </span>
              </div>
              <PatternSVG sequence={order.patron || []} />
              <div className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-center">
                <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                  PIN / Contraseña
                </span>
                <div className="flex items-center justify-center gap-2 mt-1">
                  <span className="font-mono font-bold text-sm text-slate-800">
                    {order.pin ? (showPin ? order.pin : '••••••') : 'Sin PIN'}
                  </span>
                  {order.pin && (
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      className="text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Control de Repuesto y Ganancia */}
          <div className="bg-purple-50/50 p-4 rounded-2xl border border-purple-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="font-bold text-sm text-purple-950">
                🔧 Repuesto a Pedido y Presupuesto
              </h4>
              <div className="inline-flex items-center gap-2 bg-white border border-purple-200 px-3 py-1 rounded-xl">
                <span className="text-[11px] font-semibold text-slate-500">
                  Ganancia neta mano de obra:
                </span>
                <span
                  className={`font-mono font-extrabold text-sm ${
                    gananciaNeta >= 0 ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {formatARS(gananciaNeta)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Repuesto a comprar
                </label>
                <input
                  type="text"
                  value={repuesto}
                  onChange={(e) => setRepuesto(e.target.value)}
                  placeholder="Ej: Módulo OLED Moto G52"
                  className="w-full px-3 py-2 bg-white border border-purple-200 rounded-xl text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Proveedor
                </label>
                <input
                  type="text"
                  value={proveedor}
                  onChange={(e) => setProveedor(e.target.value)}
                  placeholder="Ej: Importadora Tech"
                  className="w-full px-3 py-2 bg-white border border-purple-200 rounded-xl text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Costo repuesto ($)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={costoRepuesto}
                  onChange={(e) => setCostoRepuesto(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-purple-200 rounded-xl text-xs text-slate-800 font-mono font-bold"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Presupuesto total ($):
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={presupuesto}
                  onChange={(e) => setPresupuesto(e.target.value)}
                  className="w-28 px-3 py-1.5 bg-white border border-purple-300 rounded-xl text-xs text-slate-800 font-mono font-bold"
                />
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveWorkshop}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold transition cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Guardar datos de taller
              </button>
            </div>
          </div>

          {/* Cobro y Entrega */}
          <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center bg-slate-800/80 p-3 rounded-xl">
              <div>
                <span className="text-[10px] uppercase text-slate-400 block">Presupuesto</span>
                <span className="font-mono font-bold text-sm sm:text-base">
                  {formatARS(presupuestoNum)}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-slate-400 block">Seña / Diag.</span>
                <span className="font-mono font-bold text-sm sm:text-base text-emerald-400">
                  -{formatARS(order.sena)}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-slate-400 block">Saldo Lista</span>
                <span className="font-mono font-extrabold text-sm sm:text-base text-amber-300">
                  {formatARS(saldoBase)}
                </span>
              </div>
            </div>

            {order.pago_total ? (
              <div className="bg-emerald-500/20 border border-emerald-400/40 rounded-xl p-3.5 flex items-center justify-between">
                <div className="text-xs text-emerald-200">
                  <strong className="text-emerald-300 text-sm block">
                    ✅ Orden Cobrada y Saldada
                  </strong>
                  Retiro: {formatDateAR(order.fecha_retiro)}
                </div>
                <span className="font-mono font-extrabold text-emerald-300 text-base">PAGADO</span>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'efectivo',
                        title: '💵 Efectivo',
                        sub:
                          Number(config.descuento_efectivo_reparaciones) > 0
                            ? `-${config.descuento_efectivo_reparaciones}% OFF`
                            : 'Precio de lista'
                      },
                      {
                        id: 'transferencia',
                        title: '🏦 Transf. / Débito',
                        sub: 'Precio de lista'
                      },
                      {
                        id: 'credito',
                        title: '💳 Tarjeta Crédito',
                        sub:
                          Number(config.recargo_credito_reparaciones) > 0
                            ? `+${config.recargo_credito_reparaciones}% Recargo`
                            : 'Precio de lista'
                      }
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMedioPago(m.id)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        medioPago === m.id
                          ? 'bg-blue-600/30 border-blue-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="text-xs font-bold">{m.title}</div>
                      <div className="text-[11px] text-slate-300">{m.sub}</div>
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div>
                    <div className="text-xs text-slate-400">
                      {adj.label}{' '}
                      {adj.diff !== 0 ? `(${adj.diff > 0 ? '+' : ''}${formatARS(adj.diff)})` : ''}
                    </div>
                    <div className="text-2xl font-mono font-extrabold text-emerald-400">
                      Total a cobrar: {formatARS(adj.final)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleCollectAndDeliver}
                    className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg transition cursor-pointer"
                  >
                    Registrar Cobro y Marcar Entregado
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
