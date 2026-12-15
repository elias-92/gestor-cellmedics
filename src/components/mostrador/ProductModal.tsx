'use client'

import { useState } from 'react'
import { X, Loader2, Trash2, PackagePlus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Configuracion, Producto } from '@/types/database'
import { calcPaymentAdjustment, formatARS } from '@/lib/pricing'

interface ProductModalProps {
  product: Producto | null
  config: Configuracion
  existingCategories: string[]
  onClose: () => void
  onSaved: (message: string) => void
}

const DEFAULT_CATEGORIES = [
  'Vidrios / Hidrogel',
  'Fundas',
  'Cargadores y Cables',
  'Audio y Otros',
  'Celulares / Equipos'
]

export function ProductModal({
  product,
  config,
  existingCategories,
  onClose,
  onSaved
}: ProductModalProps) {
  const supabase = createClient()
  const isEdit = Boolean(product)

  const [nombre, setNombre] = useState(product?.nombre || '')
  const [categoria, setCategoria] = useState(product?.categoria || '')
  const [sku, setSku] = useState(product?.sku || '')
  const [costo, setCosto] = useState(
    product && Number(product.costo) > 0 ? String(product.costo) : ''
  )
  const [precioVenta, setPrecioVenta] = useState(product ? String(product.precio_venta) : '')
  const [stock, setStock] = useState(product ? String(product.stock) : '5')
  const [stockMinimo, setStockMinimo] = useState(product ? String(product.stock_minimo) : '3')
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const categorySuggestions = Array.from(new Set([...DEFAULT_CATEGORIES, ...existingCategories]))

  // Vista previa en vivo de precios y ganancia
  const costoNum = Math.max(0, Number(costo) || 0)
  const precioNum = Math.max(0, Number(precioVenta) || 0)
  const efFinal = calcPaymentAdjustment(precioNum, 'efectivo', config, 'producto').final
  const crFinal = calcPaymentAdjustment(precioNum, 'credito', config, 'producto').final
  const margin = precioNum - costoNum

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (!nombre.trim() || !categoria.trim()) {
      setErrorMsg('Completá el nombre y la categoría del producto.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        nombre: nombre.trim(),
        categoria: categoria.trim(),
        sku: sku.trim() ? sku.trim().toUpperCase() : null,
        costo: costoNum,
        precio_venta: precioNum,
        stock: Math.max(0, parseInt(stock, 10) || 0),
        stock_minimo: Math.max(0, parseInt(stockMinimo, 10) || 0)
      }

      if (isEdit && product) {
        const { error } = await supabase.from('productos').update(payload).eq('id', product.id)

        if (error) throw error
        onSaved(`Producto "${payload.nombre}" actualizado`)
      } else {
        const { error } = await supabase.from('productos').insert({
          ...payload,
          activo: true
        })

        if (error) throw error
        onSaved(`Producto "${payload.nombre}" agregado al inventario`)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al guardar el producto.'
      if (msg.toLowerCase().includes('duplicate key')) {
        setErrorMsg('Ya existe un producto con ese SKU. Usá otro código o dejalo vacío.')
      } else {
        setErrorMsg(msg)
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDeactivate = async () => {
    if (!product) return
    setSaving(true)
    setErrorMsg(null)
    try {
      // Soft-delete para conservar integridad histórica de ventas previas
      const { error } = await supabase
        .from('productos')
        .update({ activo: false })
        .eq('id', product.id)

      if (error) throw error
      onSaved(`Producto "${product.nombre}" dado de baja`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo eliminar el producto.'
      setErrorMsg(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-[#0a1628] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center">
              <PackagePlus className="w-4 h-4 text-white" />
            </span>
            <div>
              <h3 className="font-bold text-base">
                {isEdit ? 'Editar Producto' : 'Nuevo Producto de Mostrador'}
              </h3>
              <p className="text-xs text-slate-300">Cargá mercadería y controlá stock mínimo</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Formulario */}
        <form
          onSubmit={handleSubmit}
          className="p-5 space-y-4"
        >
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Nombre del Producto <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej: Funda Silicona Motorola Edge 40"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Categoría <span className="text-red-500">*</span>
              </label>
              <input
                list="prod-categories-datalist"
                required
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                placeholder="Ej: Fundas"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <datalist id="prod-categories-datalist">
                {categorySuggestions.map((c) => (
                  <option
                    key={c}
                    value={c}
                  />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Código / SKU (opcional)
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Ej: FUN-E40"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono uppercase focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Costo compra ($)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                value={costo}
                onChange={(e) => setCosto(e.target.value)}
                placeholder="Ej: 4500"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Precio Lista Venta ($) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min={0}
                step={100}
                required
                value={precioVenta}
                onChange={(e) => setPrecioVenta(e.target.value)}
                placeholder="Ej: 11500"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Vista previa de precios */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600">
              Efectivo: <strong className="font-mono text-emerald-700">{formatARS(efFinal)}</strong>
            </span>
            <span className="text-slate-600">
              Crédito: <strong className="font-mono text-amber-700">{formatARS(crFinal)}</strong>
            </span>
            <span className="text-slate-600">
              Ganancia lista:{' '}
              <strong className={`font-mono ${margin >= 0 ? 'text-blue-700' : 'text-red-600'}`}>
                {costoNum > 0 ? formatARS(margin) : '—'}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Stock Actual <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Alerta Stock Mínimo
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={stockMinimo}
                onChange={(e) => setStockMinimo(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Botones */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
            {isEdit ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleDeactivate}
                className="px-3.5 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Dar de baja
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm shadow-sm transition flex items-center gap-1.5 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Guardar Producto
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
