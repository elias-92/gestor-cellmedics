'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Plus,
  Search,
  ShoppingCart,
  Pencil,
  Check,
  FileText,
  Loader2,
  AlertTriangle,
  X
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Configuracion, MedioPago, Producto } from '@/types/database'
import { calcPaymentAdjustment, formatARS } from '@/lib/pricing'
import { ProductModal } from './ProductModal'
import { SaleReceiptModal, type CompletedSaleSummary } from './SaleReceiptModal'
import { ExcelImportButton } from '../excel/ExcelImportButton'
import { ExportBackupButton } from '../excel/ExportBackupButton'

interface MostradorClientProps {
  products: Producto[]
  config: Configuracion
}

interface CartItem {
  productId: string
  qty: number
}

export function MostradorClient({ products, config }: MostradorClientProps) {
  const router = useRouter()
  const supabase = createClient()

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('Todos')
  const [onlyLowStock, setOnlyLowStock] = useState(false)

  const [cart, setCart] = useState<CartItem[]>([])
  const [paymentMethod, setPaymentMethod] = useState<MedioPago>('efectivo')
  const [checkingOut, setCheckingOut] = useState(false)

  const [productModalOpen, setProductModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Producto | null>(null)
  const [completedSale, setCompletedSale] = useState<CompletedSaleSummary | null>(null)
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  const flash = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ text, type })
    setTimeout(() => setFeedback(null), 3200)
  }

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.categoria))).sort()
    return ['Todos', ...unique]
  }, [products])

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= p.stock_minimo).length,
    [products]
  )

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      if (category !== 'Todos' && p.categoria !== category) return false
      if (onlyLowStock && p.stock > p.stock_minimo) return false
      if (q) {
        const hay = `${p.nombre} ${p.categoria} ${p.sku || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [products, category, onlyLowStock, search])

  // Operaciones de Carrito
  const addToCart = (prod: Producto) => {
    if (prod.stock <= 0) return
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === prod.id)
      if (existing) {
        if (existing.qty >= prod.stock) {
          flash(`Stock máximo alcanzado (${prod.stock} u.)`, 'error')
          return prev
        }
        return prev.map((i) => (i.productId === prod.id ? { ...i, qty: i.qty + 1 } : i))
      }
      return [...prev, { productId: prod.id, qty: 1 }]
    })
  }

  const changeQty = (productId: string, delta: number) => {
    const prod = products.find((p) => p.id === productId)
    setCart((prev) => {
      const item = prev.find((i) => i.productId === productId)
      if (!item) return prev
      const nextQty = item.qty + delta
      if (nextQty <= 0) {
        return prev.filter((i) => i.productId !== productId)
      }
      if (prod && nextQty > prod.stock) {
        flash(`Solo hay ${prod.stock} unidades disponibles`, 'error')
        return prev
      }
      return prev.map((i) => (i.productId === productId ? { ...i, qty: nextQty } : i))
    })
  }

  const cartDetails = useMemo(() => {
    return cart
      .map((item) => {
        const product = products.find((p) => p.id === item.productId)
        return product ? { product, qty: item.qty } : null
      })
      .filter((x): x is { product: Producto; qty: number } => x !== null)
  }, [cart, products])

  const subtotal = useMemo(
    () => cartDetails.reduce((sum, item) => sum + Number(item.product.precio_venta) * item.qty, 0),
    [cartDetails]
  )

  const adj = calcPaymentAdjustment(subtotal, paymentMethod, config, 'producto')

  // Cobro atómico usando la función SQL registrar_venta_mostrador
  const handleCheckout = async () => {
    if (cartDetails.length === 0 || checkingOut) return
    setCheckingOut(true)

    try {
      const rpcItems = cartDetails.map(({ product, qty }) => ({
        producto_id: product.id,
        cantidad: qty
      }))

      const { data, error } = await supabase.rpc('registrar_venta_mostrador', {
        p_medio_pago: paymentMethod,
        p_items: rpcItems,
        p_cliente_id: null
      })

      if (error) throw error

      const row = Array.isArray(data) ? data[0] : data

      const summary: CompletedSaleSummary = {
        numeroVenta: row?.numero_venta ?? 1,
        fecha: new Date().toLocaleDateString('es-AR'),
        items: cartDetails.map(({ product, qty }) => ({
          nombre: product.nombre,
          qty,
          precio: Number(product.precio_venta)
        })),
        subtotal: Number(row?.subtotal_lista ?? subtotal),
        ajusteLabel: adj.label,
        montoAjuste: Number(row?.monto_ajuste ?? adj.diff),
        totalFinal: Number(row?.total_final ?? adj.final)
      }

      setCart([])
      setCompletedSale(summary)
      flash(`Venta #${summary.numeroVenta} cobrada (${formatARS(summary.totalFinal)})`)
      router.refresh()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al registrar la venta.'
      flash(msg, 'error')
    } finally {
      setCheckingOut(false)
    }
  }

  const descEf = Number(config.descuento_efectivo_productos) || 0
  const recCr = Number(config.recargo_credito_productos) || 0

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Mostrador / Ventas Rápidas
          </h1>
          <p className="text-sm text-slate-500">
            Catálogo ágil de accesorios con descuento automático de stock y caja.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-200 text-blue-800 px-3 py-2 rounded-xl text-xs font-semibold">
            <span>Mostrador:</span>
            <span className="bg-emerald-600 text-white px-2 py-0.5 rounded-md">
              {descEf > 0 ? `Efectivo -${descEf}%` : 'Efectivo Lista'}
            </span>
            <span className="bg-amber-600 text-white px-2 py-0.5 rounded-md">
              {recCr > 0 ? `Crédito +${recCr}%` : 'Crédito Lista'}
            </span>
          </div>
          <ExcelImportButton
            onSuccess={() => {
              router.refresh()
              flash('Productos importados')
            }}
          />
          <ExportBackupButton />
          <button
            type="button"
            onClick={() => {
              setEditingProduct(null)
              setProductModalOpen(true)
            }}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo Producto
          </button>
        </div>
      </div>

      {/* Feedback Toast en línea */}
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

      {/* Layout Principal: Catálogo (8 col) + Ticket Carrito (4 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Catálogo */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nombre, categoría o SKU (ej: Vidrio A54, Cargador 25W)..."
                  className="w-full pl-11 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setOnlyLowStock((v) => !v)}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${
                  onlyLowStock
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
                Stock bajo ({lowStockCount})
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {categories.map((cat) => {
                const active = category === cat
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`shrink-0 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#0a1628] text-white border-[#0a1628]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Grilla de Productos */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
              <div className="text-3xl mb-2">📦</div>
              <p className="font-bold text-slate-800">
                {products.length === 0
                  ? 'Todavía no cargaste productos en el mostrador'
                  : 'No hay productos que coincidan con la búsqueda'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {products.length === 0
                  ? 'Tocá "Nuevo Producto" para empezar a armar tu inventario de accesorios.'
                  : 'Probá limpiando los filtros o cargando un producto nuevo.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (products.length === 0) {
                    setEditingProduct(null)
                    setProductModalOpen(true)
                  } else {
                    setSearch('')
                    setCategory('Todos')
                    setOnlyLowStock(false)
                  }
                }}
                className="mt-4 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
              >
                {products.length === 0 ? '+ Cargar Primer Producto' : 'Ver todo el catálogo'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredProducts.map((p) => {
                const outOfStock = p.stock <= 0
                const lowStock = p.stock > 0 && p.stock <= p.stock_minimo
                const efObj = calcPaymentAdjustment(
                  Number(p.precio_venta),
                  'efectivo',
                  config,
                  'producto'
                )

                const stockBadge = outOfStock
                  ? 'bg-red-100 text-red-700 border-red-200'
                  : lowStock
                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'

                return (
                  <div
                    key={p.id}
                    onClick={() => !outOfStock && addToCart(p)}
                    className={`relative text-left bg-white p-4 rounded-2xl border border-slate-200 shadow-sm transition flex flex-col justify-between gap-3 ${
                      outOfStock
                        ? 'opacity-60'
                        : 'hover:border-blue-400 hover:shadow cursor-pointer active:scale-[0.98]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                          {p.categoria}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${stockBadge}`}
                          >
                            {outOfStock
                              ? 'Sin stock'
                              : lowStock
                                ? `⚠️ Quedan ${p.stock}`
                                : `Stock: ${p.stock}`}
                          </span>
                          <button
                            type="button"
                            title="Editar producto o stock"
                            onClick={(e) => {
                              e.stopPropagation()
                              setEditingProduct(p)
                              setProductModalOpen(true)
                            }}
                            className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-500 hover:text-blue-700 flex items-center justify-center transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <h3 className="font-bold text-sm text-slate-900 leading-snug">{p.nombre}</h3>
                      {p.sku && (
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          SKU: {p.sku}
                        </div>
                      )}
                    </div>

                    <div className="flex items-end justify-between pt-2 border-t border-slate-100">
                      <div>
                        <div className="text-[10px] text-slate-400 font-semibold">Lista</div>
                        <div className="font-mono font-extrabold text-base text-slate-900">
                          {formatARS(p.precio_venta)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-emerald-600 font-bold">
                          {efObj.diff < 0 ? `Efectivo -${Math.abs(efObj.pct)}%` : 'Efectivo'}
                        </div>
                        <div className="font-mono font-bold text-xs text-emerald-700">
                          {formatARS(efObj.final)}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Carrito Lateral */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden sticky top-20">
          <div className="bg-[#0a1628] text-white px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-emerald-400" />
              <h2 className="font-bold text-sm">Ticket de Venta Actual</h2>
            </div>
            {cartDetails.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs text-slate-400 hover:text-red-400 transition font-medium cursor-pointer"
              >
                Vaciar
              </button>
            )}
          </div>

          {/* Items */}
          <div className="p-4 space-y-2.5 max-h-72 overflow-y-auto divide-y divide-slate-100">
            {cartDetails.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                <div className="text-2xl mb-1.5">🛒</div>
                <p className="text-xs font-semibold text-slate-500">
                  Tocá cualquier producto para agregarlo
                </p>
              </div>
            ) : (
              cartDetails.map(({ product, qty }) => (
                <div
                  key={product.id}
                  className="pt-2.5 first:pt-0 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      {product.nombre}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {formatARS(product.precio_venta)} c/u
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => changeQty(product.id, -1)}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center justify-center cursor-pointer"
                    >
                      −
                    </button>
                    <span className="w-6 text-center font-mono font-bold text-xs">{qty}</span>
                    <button
                      type="button"
                      onClick={() => changeQty(product.id, 1)}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center justify-center cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  <div className="font-mono font-bold text-xs text-slate-900 w-16 text-right shrink-0">
                    {formatARS(Number(product.precio_venta) * qty)}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Medios de Pago y Totales */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Medio de Pago
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(
                  [
                    {
                      id: 'efectivo',
                      label: '💵 Efectivo',
                      badge: descEf > 0 ? `-${descEf}% OFF` : 'Precio Lista',
                      badgeClass:
                        descEf > 0
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-700'
                    },
                    {
                      id: 'transferencia',
                      label: '🏦 Transferencia / Débito',
                      badge: 'Precio Lista',
                      badgeClass: 'bg-slate-200 text-slate-700'
                    },
                    {
                      id: 'credito',
                      label: '💳 Tarjeta Crédito',
                      badge: recCr > 0 ? `+${recCr}% Recargo` : 'Precio Lista',
                      badgeClass:
                        recCr > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-700'
                    }
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-left transition cursor-pointer ${
                      paymentMethod === m.id
                        ? 'border-2 border-blue-600 bg-blue-50/70 text-[#0a1628]'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-xs font-bold">{m.label}</span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${m.badgeClass}`}
                    >
                      {m.badge}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Desglose */}
            <div className="space-y-1.5 text-sm border-t border-slate-200 pt-3">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal (Lista)</span>
                <span className="font-mono font-medium">{formatARS(subtotal)}</span>
              </div>
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-600">{adj.label}</span>
                <span
                  className={`font-mono ${
                    adj.diff < 0
                      ? 'text-emerald-600'
                      : adj.diff > 0
                        ? 'text-amber-700'
                        : 'text-slate-500'
                  }`}
                >
                  {adj.diff > 0 ? '+' : ''}
                  {formatARS(adj.diff)}
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-2 border-t border-slate-200">
                <span className="font-extrabold text-slate-900 text-base">TOTAL A COBRAR</span>
                <span className="font-mono font-extrabold text-2xl text-[#0a1628]">
                  {formatARS(adj.final)}
                </span>
              </div>
            </div>

            {/* Botones Cobro y Preview Fase 2 */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={cartDetails.length === 0 || checkingOut}
                onClick={handleCheckout}
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {checkingOut ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Registrando venta...
                  </>
                ) : (
                  <>
                    <Check className="w-5 h-5" />
                    Cobrar Venta y Descontar Stock
                  </>
                )}
              </button>

              <div>
                <button
                  type="button"
                  disabled
                  className="w-full py-2.5 px-3 rounded-xl border border-dashed border-slate-300 bg-slate-100 text-slate-500 font-semibold text-xs flex items-center justify-center gap-2 cursor-not-allowed"
                >
                  <FileText className="w-4 h-4 text-slate-400" />
                  Emitir Factura ARCA
                  <span className="bg-blue-100 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                    Fase 2
                  </span>
                </button>
                <p className="text-[10px] text-slate-400 text-center mt-1">
                  Se habilitará al conectar el Punto de Venta y certificados ARCA.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Alta / Edición de Producto */}
      {productModalOpen && (
        <ProductModal
          product={editingProduct}
          config={config}
          existingCategories={categories.filter((c) => c !== 'Todos')}
          onClose={() => {
            setProductModalOpen(false)
            setEditingProduct(null)
          }}
          onSaved={(msg) => {
            setProductModalOpen(false)
            setEditingProduct(null)
            flash(msg)
            router.refresh()
          }}
        />
      )}

      {/* Modal Comprobante de Venta */}
      {completedSale && (
        <SaleReceiptModal
          sale={completedSale}
          config={config}
          onClose={() => setCompletedSale(null)}
        />
      )}
    </div>
  )
}
