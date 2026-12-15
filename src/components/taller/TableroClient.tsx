'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Plus,
  Search,
  Wrench,
  Package,
  CheckCircle2,
  AlertTriangle,
  DollarSign,
  X
} from 'lucide-react'
import type { Configuracion, Orden } from '@/types/database'
import { formatARS } from '@/lib/pricing'
import { formatDateAR, getOrderAlert, STATUS_LIST, STATUS_STYLES } from '@/lib/taller'
import { OrderDetailModal } from './OrderDetailModal'
import { PartsShoppingModal } from './PartsShoppingModal'
import { OrderReceiptModal } from '@/components/shared/OrderReceiptModal'

interface TableroClientProps {
  orders: Orden[]
  config: Configuracion
  ingresosHoy: number
}

export function TableroClient({ orders, config, ingresosHoy }: TableroClientProps) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<string>('Todos')
  const [selectedOrder, setSelectedOrder] = useState<Orden | null>(null)
  const [receiptOrder, setReceiptOrder] = useState<Orden | null>(null)
  const [showPartsModal, setShowPartsModal] = useState(false)

  const stats = useMemo(() => {
    const active = orders.filter(
      (o) => !['Entregado', 'Sin arreglo', 'Abandonado'].includes(o.estado)
    ).length
    const waitingParts = orders.filter((o) => o.estado === 'Esperando repuesto').length
    const ready = orders.filter((o) => o.estado === 'Listo para retirar').length
    const alerts = orders.filter((o) => getOrderAlert(o, config) !== null).length
    return { active, waitingParts, ready, alerts }
  }, [orders, config])

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orders.filter((o) => {
      if (filter === 'en-taller' && ['Entregado', 'Sin arreglo', 'Abandonado'].includes(o.estado)) {
        return false
      }
      if (filter === 'alertas' && !getOrderAlert(o, config)) {
        return false
      }
      if (
        filter !== 'Todos' &&
        filter !== 'en-taller' &&
        filter !== 'alertas' &&
        o.estado !== filter
      ) {
        return false
      }
      if (q) {
        const hay =
          `#${o.numero_orden} ${o.clientes?.nombre || ''} ${o.clientes?.telefono || ''} ${o.marca} ${o.modelo} ${o.diagnostico} ${o.repuesto_desc || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [orders, filter, search, config])

  const toggleKpiFilter = (key: string) => {
    setFilter((prev) => (prev === key ? 'Todos' : key))
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Tablero de Reparaciones
          </h1>
          <p className="text-sm text-slate-500">
            Seguimiento en vivo del taller, alertas de plazos y repuestos a pedir.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPartsModal(true)}
            className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white font-semibold text-sm px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer"
          >
            <Package className="w-4 h-4" />
            Repuestos a Comprar
            <span className="bg-white/20 text-white text-xs font-bold px-2 py-0.5 rounded-full">
              {stats.waitingParts}
            </span>
          </button>
          <Link
            href="/nueva-orden"
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm px-4 py-2.5 rounded-xl shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Nuevo Ingreso
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <button
          onClick={() => toggleKpiFilter('en-taller')}
          className={`text-left bg-white p-4 rounded-2xl border shadow-sm hover:border-blue-400 transition cursor-pointer ${
            filter === 'en-taller' ? 'ring-2 ring-blue-500 border-blue-400' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              En Taller
            </span>
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2 font-mono">
            {stats.active}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">Equipos activos</p>
        </button>

        <button
          onClick={() => toggleKpiFilter('Esperando repuesto')}
          className={`text-left bg-white p-4 rounded-2xl border shadow-sm hover:border-purple-400 transition cursor-pointer ${
            filter === 'Esperando repuesto'
              ? 'ring-2 ring-purple-500 border-purple-400'
              : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Esp. Repuesto
            </span>
            <span className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-purple-700 mt-2 font-mono">
            {stats.waitingParts}
          </div>
          <p className="text-[11px] text-purple-500 font-medium mt-0.5">Clic para filtrar</p>
        </button>

        <button
          onClick={() => toggleKpiFilter('Listo para retirar')}
          className={`text-left bg-white p-4 rounded-2xl border shadow-sm hover:border-emerald-400 transition cursor-pointer ${
            filter === 'Listo para retirar'
              ? 'ring-2 ring-emerald-500 border-emerald-400'
              : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Listos Retirar
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 mt-2 font-mono">
            {stats.ready}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">Saldo por cobrar</p>
        </button>

        <button
          onClick={() => toggleKpiFilter('alertas')}
          className={`text-left bg-white p-4 rounded-2xl border shadow-sm hover:border-red-400 transition cursor-pointer ${
            filter === 'alertas' ? 'ring-2 ring-red-500 border-red-400' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Alertas
            </span>
            <span className="w-8 h-8 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-red-600 mt-2 font-mono">
            {stats.alerts}
          </div>
          <p className="text-[11px] text-red-500 font-medium mt-0.5">
            +{config.dias_alerta_taller * 24}hs / Abandono {config.dias_abandono}d
          </p>
        </button>

        <div className="col-span-2 lg:col-span-1 bg-linear-to-br from-[#0f213d] to-[#0a1628] text-white p-4 rounded-2xl shadow-sm border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Ingresos Hoy
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-emerald-400 mt-2 font-mono">
            {formatARS(ingresosHoy)}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">Taller + Mostrador</p>
        </div>
      </div>

      {/* Búsqueda y Filtros */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3.5">
        <div className="relative">
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por Nº de orden (#1001), cliente, teléfono, marca o modelo..."
            className="w-full pl-11 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {['Todos', ...STATUS_LIST.slice(0, 7)].map((st) => {
            const count =
              st === 'Todos' ? orders.length : orders.filter((o) => o.estado === st).length
            const active = filter === st
            return (
              <button
                key={st}
                onClick={() => setFilter(st)}
                className={`shrink-0 px-3 py-1.5 rounded-xl border text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? 'bg-[#0a1628] text-white border-[#0a1628] shadow-sm'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{st}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Grilla de Órdenes */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <div className="text-3xl mb-2">📱</div>
          <p className="font-bold text-slate-800">
            {orders.length === 0
              ? 'Todavía no hay órdenes cargadas'
              : 'No se encontraron órdenes con este filtro'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {orders.length === 0
              ? 'Tocá "Nuevo Ingreso" para cargar tu primer equipo.'
              : 'Probá limpiando la búsqueda o eligiendo "Todos".'}
          </p>
          {orders.length === 0 ? (
            <Link
              href="/nueva-orden"
              className="inline-block mt-4 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition"
            >
              + Cargar Primera Orden
            </Link>
          ) : (
            <button
              onClick={() => {
                setFilter('Todos')
                setSearch('')
              }}
              className="mt-4 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition cursor-pointer"
            >
              Ver todas las órdenes
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredOrders.map((order) => {
            const stStyle = STATUS_STYLES[order.estado] || STATUS_STYLES.Recibido
            const alertObj = getOrderAlert(order, config)
            const saldo = order.pago_total
              ? 0
              : Math.max(0, (Number(order.presupuesto) || 0) - (Number(order.sena) || 0))
            const hasUnlock = (order.patron && order.patron.length > 0) || Boolean(order.pin)

            return (
              <article
                key={order.id}
                onClick={() => setSelectedOrder(order)}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-blue-300 transition cursor-pointer flex flex-col justify-between overflow-hidden group"
              >
                <div className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-extrabold text-sm text-[#0a1628] bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 group-hover:bg-blue-50 group-hover:text-blue-700 transition">
                        #{order.numero_orden}
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {formatDateAR(order.fecha_recepcion)}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border ${stStyle.badge}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${stStyle.dot}`} />
                      {order.estado}
                    </span>
                  </div>

                  {alertObj && (
                    <div
                      className={`text-xs font-bold px-3 py-1.5 rounded-xl border ${alertObj.badgeClass}`}
                    >
                      {alertObj.text}
                    </div>
                  )}

                  <div>
                    <h3 className="font-extrabold text-slate-900 text-base leading-snug group-hover:text-blue-600 transition">
                      {order.marca} {order.modelo}
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-slate-600 mt-1">
                      <span className="font-semibold">
                        {order.clientes?.nombre || 'Sin cliente'}
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="font-mono text-slate-500">
                        {order.clientes?.telefono || '—'}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 line-clamp-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    {order.diagnostico}
                  </p>

                  {order.repuesto_desc && (
                    <div className="flex items-center justify-between text-[11px] bg-purple-50 text-purple-900 border border-purple-100 px-2.5 py-1.5 rounded-xl">
                      <span className="truncate font-semibold">📦 {order.repuesto_desc}</span>
                      <span className="font-mono font-bold shrink-0 ml-2">
                        {formatARS(order.costo_repuesto)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="px-4 py-3 bg-slate-50/90 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">
                        Presupuesto
                      </span>
                      <span className="font-mono font-bold text-xs text-slate-700">
                        {Number(order.presupuesto) > 0 ? formatARS(order.presupuesto) : 'A definir'}
                      </span>
                    </div>
                    <div className="h-6 w-px bg-slate-200" />
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">
                        {order.pago_total ? 'Cobrado' : 'Saldo'}
                      </span>
                      <span
                        className={`font-mono font-extrabold text-xs ${
                          order.pago_total ? 'text-emerald-600' : 'text-[#0a1628]'
                        }`}
                      >
                        {order.pago_total ? 'PAGADO ✓' : formatARS(saldo)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {hasUnlock && (
                      <span
                        title="Clave/Patrón guardado"
                        className="text-xs bg-white border border-slate-200 px-2 py-1 rounded-lg"
                      >
                        🔐
                      </span>
                    )}
                    <span className="text-xs font-bold text-blue-600">Ver →</span>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Modales */}
      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          config={config}
          onClose={() => setSelectedOrder(null)}
          onUpdated={() => router.refresh()}
          onOpenReceipt={(ord) => setReceiptOrder(ord)}
        />
      )}

      {showPartsModal && (
        <PartsShoppingModal
          orders={orders}
          onClose={() => setShowPartsModal(false)}
          onSelectOrder={(ord) => setSelectedOrder(ord)}
        />
      )}

      {receiptOrder && (
        <OrderReceiptModal
          order={receiptOrder}
          config={config}
          onClose={() => setReceiptOrder(null)}
        />
      )}
    </div>
  )
}
