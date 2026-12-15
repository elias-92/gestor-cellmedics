'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Save,
  Loader2,
  UserPlus,
  Trash2,
  RotateCcw,
  CreditCard,
  Store,
  Users,
  FileText
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Configuracion, RolUsuario, Tecnico } from '@/types/database'

const DEFAULT_LEGAL_TEXT =
  'Si el equipo no es retirado dentro del plazo de 30 (treinta) días contados desde su reparación, será considerado ABANDONADO (CF. ART 2524/5 del código civil), por lo que estaré facultado a dar destino que se considere pertinente sin necesidad de notificación previa. Por tal motivo no se aceptan reclamos posteriores. Si el cliente no notifica fallas ajenas a la reparación solicitada, no me hare responsable, por lo tanto, el cliente debe mencionar todas sus condiciones físicas y estéticas al momento de entregar el equipo a reparar, por tal motivo no se aceptarán reclamos posteriores. Como técnico, si descubro una falla o una rotura al momento de la apertura del equipo, se le notificará al cliente y el mismo deberá dar su aprobación de reparación o cambio para realizarlo. El cliente deberá abonar 15.000$ de diagnóstico, que será descontado del monto total del presupuesto. La reparación tardará de 24 a 72hs hábiles debido a que me tomo el tiempo de probar y hacer un control de calidad con la intención de brindar un servicio exitoso y una reparación 100% garantizada. El software e información personal no se modificará, ni se eliminará. En caso que el cliente lo solicite o se deba modificar su software para su correspondiente reparación será previamente notificada por mi y queda bajo responsabilidad del cliente. Se garantiza con fidelidad de los datos almacenado en el aparato, que no serán divulgados. Sin excepción.'

interface ConfiguracionClientProps {
  config: Configuracion
  tecnicos: Tecnico[]
}

export function ConfiguracionClient({
  config,
  tecnicos: initialTecnicos
}: ConfiguracionClientProps) {
  const router = useRouter()
  const supabase = createClient()

  // Estados de configuración general
  const [localNombre, setLocalNombre] = useState(config.local_nombre || 'CELLMEDICS')
  const [localDireccion, setLocalDireccion] = useState(config.local_direccion || '')
  const [descEfProd, setDescEfProd] = useState(String(config.descuento_efectivo_productos ?? 10))
  const [recCrProd, setRecCrProd] = useState(String(config.recargo_credito_productos ?? 15))
  const [descEfRep, setDescEfRep] = useState(String(config.descuento_efectivo_reparaciones ?? 0))
  const [recCrRep, setRecCrRep] = useState(String(config.recargo_credito_reparaciones ?? 15))
  const [diagnosticoMonto, setDiagnosticoMonto] = useState(
    String(config.diagnostico_monto ?? 15000)
  )
  const [diasAlertaTaller, setDiasAlertaTaller] = useState(String(config.dias_alerta_taller ?? 3))
  const [diasAbandono, setDiasAbandono] = useState(String(config.dias_abandono ?? 30))
  const [condiciones, setCondiciones] = useState(config.condiciones_servicio || DEFAULT_LEGAL_TEXT)

  // Estados de técnicos
  const [tecnicos, setTecnicos] = useState<Tecnico[]>(initialTecnicos)
  const [newTechName, setNewTechName] = useState('')
  const [newTechDni, setNewTechDni] = useState('')
  const [newTechRol, setNewTechRol] = useState<RolUsuario>('tecnico')

  const [saving, setSaving] = useState(false)
  const [techSaving, setTechSaving] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  const flash = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ text, type })
    setTimeout(() => setFeedback(null), 3500)
  }

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const { error } = await supabase
        .from('configuracion')
        .update({
          local_nombre: localNombre.trim() || 'CELLMEDICS',
          local_direccion: localDireccion.trim(),
          descuento_efectivo_productos: Math.max(0, Number(descEfProd) || 0),
          recargo_credito_productos: Math.max(0, Number(recCrProd) || 0),
          descuento_efectivo_reparaciones: Math.max(0, Number(descEfRep) || 0),
          recargo_credito_reparaciones: Math.max(0, Number(recCrRep) || 0),
          diagnostico_monto: Math.max(0, Number(diagnosticoMonto) || 0),
          dias_alerta_taller: Math.max(1, parseInt(diasAlertaTaller, 10) || 3),
          dias_abandono: Math.max(10, parseInt(diasAbandono, 10) || 30),
          condiciones_servicio: condiciones.trim() || DEFAULT_LEGAL_TEXT
        })
        .eq('id', 1)

      if (error) throw error
      flash('Configuración guardada y aplicada en todo el sistema')
      router.refresh()
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error al guardar configuración.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleAddTech = async () => {
    if (!newTechName.trim()) {
      flash('Ingresá el nombre y apellido del técnico.', 'error')
      return
    }
    setTechSaving(true)
    try {
      const { data, error } = await supabase
        .from('tecnicos')
        .insert({
          nombre: newTechName.trim(),
          dni: newTechDni.trim(),
          rol: newTechRol,
          activo: true
        })
        .select()
        .single()

      if (error) throw error
      setTecnicos((prev) => [...prev, data as Tecnico])
      setNewTechName('')
      setNewTechDni('')
      setNewTechRol('tecnico')
      flash(`Técnico "${data.nombre}" agregado`)
      router.refresh()
    } catch (err) {
      flash(err instanceof Error ? err.message : 'No se pudo agregar el técnico.', 'error')
    } finally {
      setTechSaving(false)
    }
  }

  const handleDeactivateTech = async (tech: Tecnico) => {
    if (tecnicos.length <= 1) {
      flash('Debe quedar al menos un técnico activo.', 'error')
      return
    }
    setTechSaving(true)
    try {
      const { error } = await supabase.from('tecnicos').update({ activo: false }).eq('id', tech.id)

      if (error) throw error
      setTecnicos((prev) => prev.filter((t) => t.id !== tech.id))
      flash(`Técnico "${tech.nombre}" quitado de la lista`)
      router.refresh()
    } catch (err) {
      flash(err instanceof Error ? err.message : 'No se pudo quitar el técnico.', 'error')
    } finally {
      setTechSaving(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Configuración del Sistema
          </h1>
          <p className="text-sm text-slate-500">
            Ajustá porcentajes de cobro, diagnóstico, alertas, equipo de técnicos y texto legal.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSaveConfig}
          className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm px-5 py-2.5 rounded-xl shadow-sm transition cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Guardar Configuración
        </button>
      </div>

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

      <form
        onSubmit={handleSaveConfig}
        className="space-y-6"
      >
        {/* 1. Reglas de Medios de Pago */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-bold text-slate-900 text-base">
                Reglas de Precios y Medios de Pago
              </h2>
              <p className="text-xs text-slate-500">
                Diferenciá descuentos/recargos entre ventas de mostrador y reparaciones de taller.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Mostrador / Productos */}
            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-900">🛒 Productos (Mostrador)</h3>
                <span className="text-[10px] font-bold uppercase bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                  Accesorios
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Descuento Efectivo (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={1}
                    value={descEfProd}
                    onChange={(e) => setDescEfProd(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Recargo Crédito (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={recCrProd}
                    onChange={(e) => setRecCrProd(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold text-amber-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Reparaciones / Taller */}
            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-900">🔧 Reparaciones (Taller)</h3>
                <span className="text-[10px] font-bold uppercase bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">
                  Sin desc. efectivo
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Descuento Efectivo (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={1}
                    value={descEfRep}
                    onChange={(e) => setDescEfRep(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Recargo Crédito (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={recCrRep}
                    onChange={(e) => setRecCrRep(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold text-amber-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                En <strong>0%</strong>, efectivo en reparaciones se cobra a precio de lista igual
                que transferencia.
              </p>
            </div>
          </div>
        </div>

        {/* 2. Parámetros del Local y Taller */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Store className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-bold text-slate-900 text-base">
                Parámetros del Taller y Comprobantes
              </h2>
              <p className="text-xs text-slate-500">
                Encabezados de comprobantes WhatsApp y umbrales de alertas.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nombre del Local
              </label>
              <input
                type="text"
                value={localNombre}
                onChange={(e) => setLocalNombre(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Dirección / Horario (para comprobante)
              </label>
              <input
                type="text"
                value={localDireccion}
                onChange={(e) => setLocalDireccion(e.target.value)}
                placeholder="Ej: Rosario, Santa Fe • Lun a Sáb 9:30 a 19hs"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Valor Diagnóstico ($)
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={diagnosticoMonto}
                onChange={(e) => setDiagnosticoMonto(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono font-bold text-emerald-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Alerta demora taller (días)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={diasAlertaTaller}
                onChange={(e) => setDiasAlertaTaller(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Plazo abandono equipo (días)
              </label>
              <input
                type="number"
                min={10}
                max={120}
                value={diasAbandono}
                onChange={(e) => setDiasAbandono(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* 3. Texto Legal */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-bold text-slate-900 text-base">
                  Condiciones del Servicio (Comprobante)
                </h2>
                <p className="text-xs text-slate-500">
                  Aparece en la ficha de ingreso y en cada comprobante digital.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setCondiciones(DEFAULT_LEGAL_TEXT)
                flash('Texto original restaurado (tocá Guardar para aplicar)')
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 underline self-start sm:self-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar texto original
            </button>
          </div>

          <textarea
            rows={6}
            value={condiciones}
            onChange={(e) => setCondiciones(e.target.value)}
            className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs leading-relaxed text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Guardar Todos los Cambios
            </button>
          </div>
        </div>
      </form>

      {/* 4. Gestión de Técnicos (independiente del form principal) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <span className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <Users className="w-4 h-4" />
          </span>
          <div>
            <h2 className="font-bold text-slate-900 text-base">Técnicos Habilitados</h2>
            <p className="text-xs text-slate-500">
              Aparecen en el selector de técnico al ingresar un equipo.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {tecnicos.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900">{t.nombre}</span>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                      t.rol === 'admin'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {t.rol === 'admin' ? 'Admin' : 'Técnico'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-500">DNI {t.dni || 'Sin DNI'}</div>
              </div>
              {tecnicos.length > 1 && (
                <button
                  type="button"
                  disabled={techSaving}
                  onClick={() => handleDeactivateTech(t)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:bg-red-50 px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Quitar
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-slate-100">
          <input
            type="text"
            value={newTechName}
            onChange={(e) => setNewTechName(e.target.value)}
            placeholder="Nombre y Apellido del técnico"
            className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <input
            type="text"
            value={newTechDni}
            onChange={(e) => setNewTechDni(e.target.value)}
            placeholder="DNI (ej: 40.123.456)"
            className="sm:w-40 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <select
            value={newTechRol}
            onChange={(e) => setNewTechRol(e.target.value as RolUsuario)}
            className="sm:w-32 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="tecnico">Técnico</option>
            <option value="admin">Admin</option>
          </select>
          <button
            type="button"
            disabled={techSaving}
            onClick={handleAddTech}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0a1628] hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold transition shrink-0 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Agregar
          </button>
        </div>
      </div>
    </div>
  )
}
