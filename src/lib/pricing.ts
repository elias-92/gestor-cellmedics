import type { Configuracion, MedioPago } from '@/types/database'

export function formatARS(value: number | string | null | undefined): string {
  const num = Number(value) || 0
  const sign = num < 0 ? '-' : ''
  return `${sign}$${Math.abs(Math.round(num)).toLocaleString('es-AR')}`
}

export function calcPaymentAdjustment(
  baseAmount: number,
  method: MedioPago,
  config: Pick<
    Configuracion,
    | 'descuento_efectivo_productos'
    | 'recargo_credito_productos'
    | 'descuento_efectivo_reparaciones'
    | 'recargo_credito_reparaciones'
  >,
  context: 'producto' | 'reparacion' = 'producto'
) {
  const base = Math.max(0, Number(baseAmount) || 0)
  const descEf =
    context === 'reparacion'
      ? Number(config.descuento_efectivo_reparaciones) || 0
      : Number(config.descuento_efectivo_productos) || 0
  const recCr =
    context === 'reparacion'
      ? Number(config.recargo_credito_reparaciones) || 0
      : Number(config.recargo_credito_productos) || 0

  if (method === 'efectivo') {
    if (descEf > 0) {
      const diff = -Math.round(base * (descEf / 100))
      return {
        base,
        diff,
        final: base + diff,
        pct: -descEf,
        label: `Descuento Efectivo (-${descEf}%)`
      }
    }
    return { base, diff: 0, final: base, pct: 0, label: 'Efectivo (Precio de lista)' }
  }

  if (method === 'credito') {
    if (recCr > 0) {
      const diff = Math.round(base * (recCr / 100))
      return {
        base,
        diff,
        final: base + diff,
        pct: recCr,
        label: `Recargo Tarjeta Crédito (+${recCr}%)`
      }
    }
    return { base, diff: 0, final: base, pct: 0, label: 'Tarjeta Crédito (Precio de lista)' }
  }

  return { base, diff: 0, final: base, pct: 0, label: 'Transferencia / Débito (Precio de lista)' }
}

export function cleanWhatsAppPhone(phoneStr: string): string {
  let digits = (phoneStr || '').replace(/\D/g, '')
  if (!digits) return ''
  if (!digits.startsWith('54')) digits = `549${digits}`
  return digits
}
