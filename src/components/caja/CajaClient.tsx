'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDownCircle, ArrowUpCircle, Wallet, Plus, Loader2, Calendar } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { MedioPago, MovimientoCaja } from '@/types/database'
import { formatARS } from '@/lib/pricing'

interface CajaClientProps {
  movimientos: MovimientoCaja[]
}

const CATEGORIA_LABELS: Record<MovimientoCaja['categoria'], string> = {
  venta_mostrador: 'Venta Mostrador',
  reparacion_sena: 'Seña / Diagnóstico',
  reparacion_saldo: 'Saldo Reparación',
  compra_repuesto: 'Compra Repuesto',
  gasto_local: 'Gasto del Local',
  retiro: 'Retiro de Caja',
  otro: 'Otro'
}

const MEDIO_LABELS: Record<MedioPago, string> = {
  efectivo: '💵 Efectivo',
  transferencia: '🏦 Transf. / Débito',
  credito: '💳 Crédito'
}

// Tipos de rango disponibles
type RangeType = 'hoy' | '7d' | '30d' | 'personalizado'

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre'
]

export function CajaClient({ movimientos }: CajaClientProps) {
  const router = useRouter()
  const supabase = createClient()

  const [range, setRange] = useState<RangeType>('hoy')
  const [tipoFiltro, setTipoFiltro] = useState<'todos' | 'ingreso' | 'egreso'>('todos')

  // Selector de mes/año personalizado
  const ahora = new Date()
  const [mesSeleccionado, setMesSeleccionado] = useState(ahora.getMonth())
  const [anioSeleccionado, setAnioSeleccionado] = useState(ahora.getFullYear())

  // Años disponibles (desde el primer movimiento hasta el año actual + 1)
  const aniosDisponibles = useMemo(() => {
    const aniosSet = new Set<number>()
    const anioActual = new Date().getFullYear()
    aniosSet.add(anioActual)
    aniosSet.add(anioActual + 1)
    for (const m of movimientos) {
      const y = new Date(m.fecha).getFullYear()
      if (!isNaN(y)) aniosSet.add(y)
    }
    return Array.from(aniosSet).sort((a, b) => b - a) // descendente
  }, [movimientos])

  // Formulario nuevo movimiento manual
  const [tipo, setTipo] = useState<'egreso' | 'ingreso'>('egreso')
  const [categoria, setCategoria] = useState<MovimientoCaja['categoria']>('compra_repuesto')
  const [medioPago, setMedioPago] = useState<MedioPago>('efectivo')
  const [concepto, setConcepto] = useState('')
  const [monto, setMonto] = useState('')
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  const flash = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ text, type })
    setTimeout(() => setFeedback(null), 3000)
  }

  // Cálculo de fecha de inicio y fin según el rango seleccionado
  const { startDate, endDate } = useMemo(() => {
    const now = new Date()
    const start = new Date()
    const end = new Date()

    switch (range) {
      case 'hoy':
        start.setHours(0, 0, 0, 0)
        end.setHours(23, 59, 59, 999)
        break

      case '7d':
        start.setDate(now.getDate() - 7)
        start.setHours(0, 0, 0, 0)
        end.setHours(23, 59, 59, 999)
        break

      case '30d':
        start.setDate(now.getDate() - 30)
        start.setHours(0, 0, 0, 0)
        end.setHours(23, 59, 59, 999)
        break

      case 'personalizado':
        start.setFullYear(anioSeleccionado, mesSeleccionado, 1)
        start.setHours(0, 0, 0, 0)
        end.setFullYear(anioSeleccionado, mesSeleccionado + 1, 0)
        end.setHours(23, 59, 59, 999)
        break
    }

    return { startDate: start, endDate: end }
  }, [range, mesSeleccionado, anioSeleccionado])

  const filtered = useMemo(() => {
    return movimientos.filter((m) => {
      const fecha = new Date(m.fecha)
      const fechaOk = fecha >= startDate && fecha <= endDate
      const tipoOk = tipoFiltro === 'todos' || m.tipo === tipoFiltro
      return fechaOk && tipoOk
    })
  }, [movimientos, startDate, endDate, tipoFiltro])

  const resumen = useMemo(() => {
    let ingresos = 0
    let egresos = 0
    const porMedio: Record<MedioPago, number> = {
      efectivo: 0,
      transferencia: 0,
      credito: 0
    }

    for (const m of filtered) {
      const val = Number(m.monto) || 0
      if (m.tipo === 'ingreso') {
        ingresos += val
        porMedio[m.medio_pago] += val
      } else {
        egresos += val
        porMedio[m.medio_pago] -= val
      }
    }

    return {
      ingresos,
      egresos,
      neto: ingresos - egresos,
      porMedio
    }
  }, [filtered])

  const handleAddMovement = async (e: React.FormEvent) => {
    e.preventDefault()
    const montoNum = Math.max(0, Number(monto) || 0)
    if (!concepto.trim() || montoNum <= 0) {
      flash('Ingresá un concepto y un monto mayor a cero.', 'error')
      return
    }

    setSaving(true)
    try {
      const {
        data: { user }
      } = await supabase.auth.getUser()

      const { error } = await supabase.from('movimientos_caja').insert({
        tipo,
        categoria,
        concepto: concepto.trim(),
        monto: montoNum,
        medio_pago: medioPago,
        usuario_id: user?.id || null
      })

      if (error) throw error

      setConcepto('')
      setMonto('')
      flash(`${tipo === 'egreso' ? 'Egreso' : 'Ingreso'} de ${formatARS(montoNum)} registrado`)
      router.refresh()
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error al registrar movimiento.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6">
      {/* Encabezado + Selectores de Período y Tipo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Caja Diaria y Movimientos
          </h1>
          <p className="text-sm text-slate-500">
            Arqueo automático de taller + mostrador y registro de gastos o compra de repuestos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector de período */}
          <div className="inline-flex items-center bg-white border border-slate-200 p-1 rounded-xl shadow-xs">
            {(
              [
                { id: 'hoy', label: 'Hoy' },
                { id: '7d', label: '7 días' },
                { id: '30d', label: '30 días' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  range === opt.id ? 'bg-[#0a1628] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setRange('personalizado')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                range === 'personalizado'
                  ? 'bg-[#0a1628] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              📅 Mes/Año
            </button>
          </div>

          {/* Selector de tipo */}
          <div className="inline-flex items-center bg-white border border-slate-200 p-1 rounded-xl shadow-xs">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'ingreso', label: 'Ingresos' },
                { id: 'egreso', label: 'Egresos' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTipoFiltro(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  tipoFiltro === opt.id
                    ? opt.id === 'ingreso'
                      ? 'bg-emerald-600 text-white'
                      : opt.id === 'egreso'
                        ? 'bg-rose-600 text-white'
                        : 'bg-[#0a1628] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Selector de mes/año personalizado */}
      {range === 'personalizado' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-slate-600">Consultar período:</span>
          <select
            value={mesSeleccionado}
            onChange={(e) => setMesSeleccionado(Number(e.target.value))}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold"
          >
            {MESES.map((mes, idx) => (
              <option
                key={idx}
                value={idx}
              >
                {mes}
              </option>
            ))}
          </select>
          <select
            value={anioSeleccionado}
            onChange={(e) => setAnioSeleccionado(Number(e.target.value))}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold"
          >
            {aniosDisponibles.map((anio) => (
              <option
                key={anio}
                value={anio}
              >
                {anio}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500">
            {MESES[mesSeleccionado]} {anioSeleccionado}
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold ${
            feedback.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.type === 'error' ? '⚠️ ' : '✅ '}
          {feedback.text}
        </div>
      )}

      {/* KPIs Principales */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Ingresos
            </span>
            <ArrowUpCircle className="w-5 h-5 text-emerald-500" />
          </div>
          <div className="text-3xl font-mono font-extrabold text-emerald-600 mt-2">
            {formatARS(resumen.ingresos)}
          </div>
          <p className="text-xs text-slate-400 mt-1">Ventas, señas y saldos cobrados</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Egresos
            </span>
            <ArrowDownCircle className="w-5 h-5 text-rose-500" />
          </div>
          <div className="text-3xl font-mono font-extrabold text-rose-600 mt-2">
            {formatARS(resumen.egresos)}
          </div>
          <p className="text-xs text-slate-400 mt-1">Repuestos, gastos del local y retiros</p>
        </div>

        <div className="bg-linear-to-br from-[#0f213d] to-[#0a1628] text-white p-5 rounded-2xl border border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Balance Neto
            </span>
            <Wallet className="w-5 h-5 text-blue-400" />
          </div>
          <div className="text-3xl font-mono font-extrabold text-white mt-2">
            {formatARS(resumen.neto)}
          </div>
          <div className="flex flex-wrap gap-2 mt-2 text-[11px] text-slate-300">
            <span>Ef: {formatARS(resumen.porMedio.efectivo)}</span>
            <span>•</span>
            <span>Trf: {formatARS(resumen.porMedio.transferencia)}</span>
            <span>•</span>
            <span>Créd: {formatARS(resumen.porMedio.credito)}</span>
          </div>
        </div>
      </div>

      {/* Layout: Formulario Rápido (4 col) + Listado de Movimientos (8 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Registrar Movimiento Manual */}
        <form
          onSubmit={handleAddMovement}
          className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4"
        >
          <h2 className="font-bold text-sm text-slate-900 border-b border-slate-100 pb-3">
            Registrar Gasto o Movimiento Manual
          </h2>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setTipo('egreso')
                setCategoria('compra_repuesto')
              }}
              className={`py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                tipo === 'egreso'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              − Egreso / Gasto
            </button>
            <button
              type="button"
              onClick={() => {
                setTipo('ingreso')
                setCategoria('otro')
              }}
              className={`py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                tipo === 'ingreso'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              + Ingreso Extra
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Categoría</label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as MovimientoCaja['categoria'])}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold"
            >
              {tipo === 'egreso' ? (
                <>
                  <option value="compra_repuesto">Compra de Repuesto</option>
                  <option value="gasto_local">Gasto del Local</option>
                  <option value="retiro">Retiro de Caja</option>
                  <option value="otro">Otro Egreso</option>
                </>
              ) : (
                <>
                  <option value="otro">Otro Ingreso</option>
                  <option value="reparacion_sena">Seña / Diagnóstico</option>
                  <option value="venta_mostrador">Venta Mostrador</option>
                </>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Medio de Pago</label>
            <select
              value={medioPago}
              onChange={(e) => setMedioPago(e.target.value as MedioPago)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold"
            >
              <option value="efectivo">💵 Efectivo</option>
              <option value="transferencia">🏦 Transferencia / Débito</option>
              <option value="credito">💳 Tarjeta Crédito</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Concepto <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
              placeholder={
                tipo === 'egreso'
                  ? 'Ej: Módulo Moto G52 (Importadora Tech)'
                  : 'Ej: Cambio de caja inicial'
              }
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Monto ($) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              min={1}
              step="any"
              required
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              onWheel={(e) => e.currentTarget.blur()}
              placeholder="Ej: 32000"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-[#0a1628] hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Guardar Movimiento
          </button>
        </form>

        {/* Historial de Movimientos */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-400" />
              <h2 className="font-bold text-sm text-slate-900">
                Movimientos del período ({filtered.length})
              </h2>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="p-10 text-center text-slate-500">
              <div className="text-3xl mb-2">📒</div>
              <p className="font-bold text-slate-800 text-sm">
                No hay movimientos registrados en este período
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Cada venta, seña, cobro de orden o gasto aparecerá aquí automáticamente.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((m) => {
                const isIngreso = m.tipo === 'ingreso'
                const fechaFmt = new Date(m.fecha).toLocaleString('es-AR', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'America/Argentina/Buenos_Aires'
                })

                return (
                  <div
                    key={m.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isIngreso
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {CATEGORIA_LABELS[m.categoria] || m.categoria}
                        </span>
                        <span
                          className="text-[11px] text-slate-400 font-mono"
                          suppressHydrationWarning
                        >
                          {fechaFmt}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {MEDIO_LABELS[m.medio_pago]}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-slate-800 mt-1 truncate">
                        {m.concepto}
                      </p>
                    </div>

                    <div
                      className={`font-mono font-extrabold text-sm sm:text-base shrink-0 ${
                        isIngreso ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {isIngreso ? '+' : '-'}
                      {formatARS(m.monto)}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
