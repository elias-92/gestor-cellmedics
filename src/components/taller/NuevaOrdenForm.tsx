'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Loader2, CheckCircle2, Search, UserCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Cliente, Configuracion, Orden, Tecnico } from '@/types/database'
import { calcPaymentAdjustment, formatARS } from '@/lib/pricing'
import { PatternLockPad } from './PatternLockPad'
import { SignaturePad, type SignaturePadHandle } from './SignaturePad'
import { OrderReceiptModal } from '@/components/shared/OrderReceiptModal'

const QUICK_BRANDS = ['Samsung', 'Motorola', 'iPhone', 'Xiaomi', 'TCL', 'Otra']
const ACCESORIOS_OPTIONS = ['Cargador', 'Batería', 'Chip', 'Tarjeta SD', 'Tipo batería', 'Funda']

interface NuevaOrdenFormProps {
  config: Configuracion
  tecnicos: Tecnico[]
  defaultTecnicoId: string
}

export function NuevaOrdenForm({ config, tecnicos, defaultTecnicoId }: NuevaOrdenFormProps) {
  const router = useRouter()
  const supabase = createClient()
  const sigRef = useRef<SignaturePadHandle | null>(null)

  // Cliente (con búsqueda de existentes)
  const [selectedClienteId, setSelectedClienteId] = useState<string | null>(null)
  const [clienteSearchResults, setClienteSearchResults] = useState<Cliente[]>([])
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [dni, setDni] = useState('')

  // Equipo
  const [marca, setMarca] = useState('')
  const [modelo, setModelo] = useState('')
  const [estadoFisico, setEstadoFisico] = useState('')
  const [accesorios, setAccesorios] = useState<string[]>([])
  const [tipoBateriaDetalle, setTipoBateriaDetalle] = useState('')

  // Desbloqueo
  const [patron, setPatron] = useState<number[]>([])
  const [pin, setPin] = useState('')

  // Diagnóstico y Presupuesto
  const [diagnostico, setDiagnostico] = useState('')
  const [abonoDiagnostico, setAbonoDiagnostico] = useState(true)
  const [diagnosticoMonto, setDiagnosticoMonto] = useState(
    Number(config.diagnostico_monto) || 15000
  )
  const [presupuesto, setPresupuesto] = useState('')
  const [senaExtra, setSenaExtra] = useState('')
  const [pagoTotal, setPagoTotal] = useState(false)

  // Técnico y UI
  const [tecnicoId, setTecnicoId] = useState(defaultTecnicoId)
  const [showLegal, setShowLegal] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [createdOrder, setCreatedOrder] = useState<Orden | null>(null)

  // Cálculos en vivo (Reparaciones respetan config.descuento_efectivo_reparaciones = 0)
  const presupuestoNum = Math.max(0, Number(presupuesto) || 0)
  const senaExtraNum = Math.max(0, Number(senaExtra) || 0)
  const senaTotal = pagoTotal
    ? presupuestoNum
    : (abonoDiagnostico ? diagnosticoMonto : 0) + senaExtraNum
  const saldo = pagoTotal ? 0 : Math.max(0, presupuestoNum - senaTotal)
  const efAdj = calcPaymentAdjustment(saldo, 'efectivo', config, 'reparacion')
  const crAdj = calcPaymentAdjustment(saldo, 'credito', config, 'reparacion')

  // Buscar clientes existentes al escribir nombre o teléfono
  const searchClientes = async (query: string) => {
    const clean = query.trim()
    if (clean.length < 2) {
      setClienteSearchResults([])
      return
    }
    const { data } = await supabase
      .from('clientes')
      .select('*')
      .or(`nombre.ilike.%${clean}%,telefono.ilike.%${clean}%`)
      .limit(5)
    setClienteSearchResults((data as Cliente[]) || [])
  }

  const selectExistingCliente = (c: Cliente) => {
    setSelectedClienteId(c.id)
    setNombre(c.nombre)
    setTelefono(c.telefono)
    setDni(c.dni || '')
    setClienteSearchResults([])
  }

  const toggleAccesorio = (item: string) => {
    setAccesorios((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (
      !nombre.trim() ||
      !telefono.trim() ||
      !marca.trim() ||
      !modelo.trim() ||
      !diagnostico.trim()
    ) {
      setErrorMsg('Completá todos los campos obligatorios marcados con *.')
      return
    }

    setSubmitting(true)

    try {
      // 1. Obtener o crear Cliente
      let clienteId = selectedClienteId
      let clienteObj: Cliente | null = null

      if (clienteId) {
        const { data: updatedClient, error: cliUpdErr } = await supabase
          .from('clientes')
          .update({
            nombre: nombre.trim(),
            telefono: telefono.trim(),
            dni: dni.trim()
          })
          .eq('id', clienteId)
          .select()
          .single()

        if (cliUpdErr) throw cliUpdErr
        clienteObj = updatedClient as Cliente
      } else {
        const { data: newClient, error: cliErr } = await supabase
          .from('clientes')
          .insert({
            nombre: nombre.trim(),
            telefono: telefono.trim(),
            dni: dni.trim()
          })
          .select()
          .single()

        if (cliErr) throw cliErr
        clienteObj = newClient as Cliente
        clienteId = clienteObj.id
      }

      // 2. Subir firma digital al bucket 'firmas' si el cliente firmó
      let firmaUrl: string | null = null
      const sigBlob = await sigRef.current?.toBlob()
      if (sigBlob) {
        const fileName = `firma-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`
        const { error: uploadErr } = await supabase.storage
          .from('firmas')
          .upload(fileName, sigBlob, { contentType: 'image/png' })

        if (!uploadErr) {
          const { data: pubData } = supabase.storage.from('firmas').getPublicUrl(fileName)
          firmaUrl = pubData.publicUrl
        }
      }

      // 3. Resolver snapshot del técnico
      const tec = tecnicos.find((t) => t.id === tecnicoId)
      const tecnicoSnapshot = tec ? `${tec.nombre} - DNI ${tec.dni || 'Sin DNI'}` : 'CELLMEDICS'

      // 4. Insertar Orden
      const { data: insertedOrder, error: ordErr } = await supabase
        .from('ordenes')
        .insert({
          cliente_id: clienteId,
          tecnico_id: tec?.id || null,
          tecnico_nombre_snapshot: tecnicoSnapshot,
          marca: marca.trim(),
          modelo: modelo.trim(),
          estado_fisico: estadoFisico.trim(),
          accesorios,
          tipo_bateria_detalle: accesorios.includes('Tipo batería')
            ? tipoBateriaDetalle.trim()
            : '',
          patron,
          pin: pin.trim(),
          diagnostico: diagnostico.trim(),
          estado: 'Recibido',
          presupuesto: presupuestoNum,
          sena: senaTotal,
          abono_diagnostico: abonoDiagnostico,
          pago_total: pagoTotal,
          monto_cobrado_final: pagoTotal ? presupuestoNum : 0,
          firma_cliente_url: firmaUrl
        })
        .select('*, clientes(*)')
        .single()

      if (ordErr) throw ordErr

      // 5. Registrar ingreso en movimientos_caja si dejó seña / diagnóstico
      if (senaTotal > 0) {
        const {
          data: { user }
        } = await supabase.auth.getUser()

        await supabase.from('movimientos_caja').insert({
          tipo: 'ingreso',
          categoria: pagoTotal ? 'reparacion_saldo' : 'reparacion_sena',
          concepto: `${pagoTotal ? 'Pago total ingreso' : 'Seña / Diagnóstico'} Orden #${insertedOrder.numero_orden} (${marca.trim()} ${modelo.trim()})`,
          monto: senaTotal,
          medio_pago: 'efectivo',
          orden_id: insertedOrder.id,
          usuario_id: user?.id || null
        })
      }

      setCreatedOrder(insertedOrder as Orden)
      router.refresh()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al guardar la orden.'
      setErrorMsg(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6">
      {/* Cabecera */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t-4 border-t-blue-600">
        <div>
          <span className="bg-[#0a1628] text-white font-extrabold text-xs tracking-widest px-2.5 py-1 rounded-lg">
            {config.local_nombre}
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-2">
            Ficha de Ingreso de Equipo
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Registro digital con firma en pantalla, patrón de desbloqueo y comprobante para
            WhatsApp.
          </p>
        </div>
        <div className="text-left sm:text-right bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200 shrink-0">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
            Fecha de Recepción
          </div>
          <div className="font-mono font-bold text-slate-800 text-base">
            {new Date().toLocaleDateString('es-AR')}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm font-semibold px-4 py-3 rounded-xl">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        {/* 1. Datos del Cliente */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center">
                1
              </span>
              <h2 className="font-bold text-slate-900">Datos del Cliente</h2>
            </div>
            {selectedClienteId && (
              <button
                type="button"
                onClick={() => {
                  setSelectedClienteId(null)
                  setNombre('')
                  setTelefono('')
                  setDni('')
                }}
                className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Cliente existente (cambiar)
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 relative">
            <div className="relative">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Nombre y Apellido <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => {
                    setNombre(e.target.value)
                    setSelectedClienteId(null)
                    searchClientes(e.target.value)
                  }}
                  placeholder="Ej: Lucía Fernández"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <Search className="w-4 h-4 text-slate-300 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {clienteSearchResults.length > 0 && (
                <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
                  {clienteSearchResults.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => selectExistingCliente(c)}
                      className="w-full px-3 py-2 text-left hover:bg-blue-50 border-b last:border-b-0 border-slate-100 text-xs cursor-pointer"
                    >
                      <div className="font-bold text-slate-800">{c.nombre}</div>
                      <div className="text-slate-500 font-mono">
                        {c.telefono} {c.dni ? `• DNI ${c.dni}` : ''}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Teléfono (WhatsApp) <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="Ej: 341 555-8291"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">DNI</label>
              <input
                type="text"
                value={dni}
                onChange={(e) => setDni(e.target.value)}
                placeholder="Ej: 38.420.115"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* 2. Datos del Equipo y Accesorios */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center">
              2
            </span>
            <h2 className="font-bold text-slate-900">Datos del Equipo y Accesorios</h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2">
              Marca del Equipo <span className="text-red-500">*</span>
            </label>
            <div className="flex flex-wrap gap-2 mb-2.5">
              {QUICK_BRANDS.map((b) => {
                const active = marca === b
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setMarca(b === 'Otra' ? '' : b)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50'
                    }`}
                  >
                    {b}
                  </button>
                )
              })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="text"
                required
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                placeholder="Marca (ej: Samsung)"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                type="text"
                required
                value={modelo}
                onChange={(e) => setModelo(e.target.value)}
                placeholder="Modelo exacto (ej: Galaxy A54 5G)"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Estado físico / estético al ingreso{' '}
              <span className="font-normal text-slate-400">
                (respalda cláusula de fallas ajenas)
              </span>
            </label>
            <input
              type="text"
              value={estadoFisico}
              onChange={(e) => setEstadoFisico(e.target.value)}
              placeholder="Ej: Tapa trasera astillada, rayones en marco, ingresa apagado / mojado..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2">
              Accesorios entregados con el equipo
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              {ACCESORIOS_OPTIONS.map((item) => {
                const checked = accesorios.includes(item)
                return (
                  <label
                    key={item}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition select-none ${
                      checked
                        ? 'border-blue-400 bg-blue-50/70'
                        : 'border-slate-200 bg-slate-50 hover:bg-blue-50/30'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAccesorio(item)}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-xs font-semibold text-slate-700">{item}</span>
                  </label>
                )
              })}
            </div>
            {accesorios.includes('Tipo batería') && (
              <div className="mt-2.5">
                <input
                  type="text"
                  value={tipoBateriaDetalle}
                  onChange={(e) => setTipoBateriaDetalle(e.target.value)}
                  placeholder="Especificar tipo de batería (ej: Interna sellada / Extraíble)"
                  className="w-full sm:w-1/2 px-3.5 py-2 bg-blue-50/60 border border-blue-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}
          </div>
        </div>

        {/* 3. Patrón y PIN */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center">
                3
              </span>
              <h2 className="font-bold text-slate-900">Patrón de Desbloqueo y PIN</h2>
            </div>
            <span className="text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 rounded-full">
              🔒 Se oculta en el comprobante
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <PatternLockPad
              value={patron}
              onChange={setPatron}
            />

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  PIN / Contraseña de pantalla
                </label>
                <input
                  type="text"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Ej: 2580 o clave alfanumérica"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Visible solo dentro del taller. En el comprobante WhatsApp sale tapado como{' '}
                  <span className="font-mono font-bold">****</span>.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 4. Diagnóstico y Presupuesto */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center">
              4
            </span>
            <h2 className="font-bold text-slate-900">Diagnóstico, Seña y Presupuesto</h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Diagnóstico de reparación / Falla reportada <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={2}
              required
              value={diagnostico}
              onChange={(e) => setDiagnostico(e.target.value)}
              placeholder="Ej: Pantalla astillada sin imagen, revisar pin de carga..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-start sm:items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={abonoDiagnostico}
                onChange={(e) => setAbonoDiagnostico(e.target.checked)}
                className="mt-0.5 sm:mt-0 w-5 h-5 rounded text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <div className="text-sm font-bold text-emerald-950">
                  Abonó diagnóstico ({formatARS(diagnosticoMonto)})
                </div>
                <p className="text-xs text-emerald-800/80">
                  Ingresa automáticamente a caja hoy y se descuenta del presupuesto final.
                </p>
              </div>
            </label>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-semibold text-emerald-800">Valor diag.: $</span>
              <input
                type="number"
                min={0}
                step={1000}
                value={diagnosticoMonto}
                onChange={(e) => setDiagnosticoMonto(Math.max(0, Number(e.target.value) || 0))}
                className="w-24 px-2 py-1 text-xs font-mono font-bold bg-white border border-emerald-300 rounded-lg text-emerald-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Presupuesto estimado ($)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={presupuesto}
                onChange={(e) => setPresupuesto(e.target.value)}
                placeholder="Ej: 65000"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Seña adicional ($)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={senaExtra}
                onChange={(e) => setSenaExtra(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                ¿Pago total al ingresar?
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPagoTotal(false)}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    !pagoTotal
                      ? 'bg-[#0a1628] text-white border-[#0a1628]'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => setPagoTotal(true)}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    pagoTotal
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  Sí
                </button>
              </div>
            </div>
          </div>

          {/* Resumen en vivo */}
          <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Seña / Diag. Total
                </div>
                <div className="text-lg font-bold font-mono text-emerald-400">
                  {formatARS(senaTotal)}
                </div>
              </div>
              <div className="h-8 w-px bg-slate-700 hidden sm:block" />
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Saldo Pendiente (Lista)
                </div>
                <div className="text-xl font-extrabold font-mono text-white">
                  {pagoTotal ? 'PAGADO' : formatARS(saldo)}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 bg-slate-800 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-xl text-xs font-semibold">
                💵 Efectivo / Transf.:{' '}
                <strong className="font-mono">{formatARS(efAdj.final)}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 bg-amber-500/20 border border-amber-400/30 text-amber-300 px-3 py-1.5 rounded-xl text-xs font-semibold">
                💳 Crédito (+{config.recargo_credito_reparaciones}%):{' '}
                <strong className="font-mono">{formatARS(crAdj.final)}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* 5. Condiciones del Servicio */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => setShowLegal((v) => !v)}
            className="w-full px-5 sm:px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center">
                5
              </span>
              <div>
                <h2 className="font-bold text-slate-900 text-sm sm:text-base">
                  Condiciones del Servicio — {config.local_nombre}
                </h2>
                <p className="text-xs text-slate-500">
                  Plazo 24-72hs hábiles, diagnóstico {formatARS(config.diagnostico_monto)} y
                  abandono a los {config.dias_abandono} días
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-5 h-5 text-slate-400 transition-transform ${
                showLegal ? 'rotate-180' : ''
              }`}
            />
          </button>
          {showLegal && (
            <div className="px-5 sm:px-6 pb-5 border-t border-slate-100 pt-4 bg-slate-50/70">
              <p className="text-xs leading-relaxed text-slate-700 text-justify">
                {config.condiciones_servicio}
              </p>
            </div>
          )}
        </div>

        {/* 6. Firmas */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center">
              6
            </span>
            <h2 className="font-bold text-slate-900">Conformidad y Firmas</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <SignaturePad ref={sigRef} />

            <div className="flex flex-col justify-between space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Técnico que recibe el equipo
                </label>
                <select
                  value={tecnicoId}
                  onChange={(e) => setTecnicoId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {tecnicos.map((t) => (
                    <option
                      key={t.id}
                      value={t.id}
                    >
                      {t.nombre} — DNI {t.dni || 'Sin DNI'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="bg-slate-100 rounded-xl p-3 border border-slate-200">
                <p className="text-[11px] font-bold text-slate-700 leading-snug">
                  NOTA: FIRMANDO ESTE FORMULARIO, USTED NOS DA SU CONFORMIDAD Y ACEPTA NUESTROS
                  TÉRMINOS Y CONDICIONES.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Botones Finales */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => router.push('/')}
            className="w-full sm:w-auto px-5 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm transition cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Guardando orden...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                Guardar Orden y Generar Comprobante
              </>
            )}
          </button>
        </div>
      </form>

      {/* Modal inmediato al guardar */}
      {createdOrder && (
        <OrderReceiptModal
          order={createdOrder}
          config={config}
          onClose={() => {
            setCreatedOrder(null)
            router.push('/')
          }}
        />
      )}
    </div>
  )
}
