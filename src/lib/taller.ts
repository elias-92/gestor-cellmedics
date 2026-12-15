import type { Configuracion, EstadoOrden, Orden } from '@/types/database'
import { calcPaymentAdjustment, formatARS } from './pricing'

export const STATUS_LIST: EstadoOrden[] = [
  'Recibido',
  'En diagnóstico',
  'Esperando aprobación',
  'Esperando repuesto',
  'En reparación',
  'Listo para retirar',
  'Entregado',
  'Sin arreglo',
  'Abandonado'
]

export const STATUS_STYLES: Record<EstadoOrden, { badge: string; dot: string }> = {
  Recibido: {
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-500'
  },
  'En diagnóstico': {
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dot: 'bg-indigo-500'
  },
  'Esperando aprobación': {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500'
  },
  'Esperando repuesto': {
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
    dot: 'bg-purple-600'
  },
  'En reparación': {
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-600'
  },
  'Listo para retirar': {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500'
  },
  Entregado: {
    badge: 'bg-teal-50 text-teal-800 border-teal-200',
    dot: 'bg-teal-600'
  },
  'Sin arreglo': {
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500'
  },
  Abandonado: {
    badge: 'bg-red-100 text-red-800 border-red-300',
    dot: 'bg-red-700'
  }
}

export function formatDateAR(isoString: string | null | undefined): string {
  if (!isoString) return '—'
  const d = new Date(isoString)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })
}

export function diffDaysFromNow(isoString: string | null | undefined): number {
  if (!isoString) return 0
  const start = new Date(isoString).getTime()
  if (Number.isNaN(start)) return 0
  return Math.max(0, Math.floor((Date.now() - start) / (1000 * 60 * 60 * 24)))
}

export function getOrderAlert(order: Orden, config: Configuracion) {
  const diasAbandono = config.dias_abandono || 30
  const diasTaller = config.dias_alerta_taller || 3

  if (order.estado === 'Listo para retirar') {
    const diasListo = diffDaysFromNow(order.fecha_listo || order.updated_at)
    if (diasListo >= Math.max(1, diasAbandono - 5)) {
      return {
        type: 'abandonment' as const,
        diasListo,
        badgeClass: 'bg-red-100 text-red-700 border-red-300',
        text: `🚨 ${diasListo}/${diasAbandono} días - Riesgo abandono`
      }
    }
  }

  const activeStates: EstadoOrden[] = [
    'Recibido',
    'En diagnóstico',
    'Esperando aprobación',
    'Esperando repuesto',
    'En reparación'
  ]

  if (activeStates.includes(order.estado)) {
    const diasEnTaller = diffDaysFromNow(order.fecha_recepcion)
    if (diasEnTaller > diasTaller) {
      return {
        type: 'delay' as const,
        diasEnTaller,
        badgeClass: 'bg-orange-100 text-orange-800 border-orange-300',
        text: `⚠️ +${diasTaller * 24}hs hábiles (${diasEnTaller} días en taller)`
      }
    }
  }

  return null
}

export function buildWhatsAppOrderMessage(order: Orden, config: Configuracion): string {
  const local = config.local_nombre || 'CELLMEDICS'
  const clienteNombre = order.clientes?.nombre || 'Cliente'
  const saldo = order.pago_total
    ? 0
    : Math.max(0, (Number(order.presupuesto) || 0) - (Number(order.sena) || 0))

  const ef = calcPaymentAdjustment(saldo, 'efectivo', config, 'reparacion')
  const cr = calcPaymentAdjustment(saldo, 'credito', config, 'reparacion')
  const diasAbandono = config.dias_abandono || 30
  const diasListo = diffDaysFromNow(order.fecha_listo || order.updated_at)

  const lineaEfectivo =
    ef.diff < 0
      ? `• Efectivo (${Math.abs(ef.pct)}% OFF): ${formatARS(ef.final)}\n• Transferencia / Débito: ${formatARS(saldo)}`
      : `• Efectivo / Transferencia / Débito: ${formatARS(saldo)}`

  const lineaCredito =
    cr.diff > 0
      ? `• Tarjeta Crédito (+${cr.pct}%): ${formatARS(cr.final)}`
      : `• Tarjeta Crédito: ${formatARS(cr.final)}`

  switch (order.estado) {
    case 'Recibido':
    case 'En diagnóstico':
      return `¡Hola ${clienteNombre}! Confirmamos el ingreso de tu *${order.marca} ${order.modelo}* en *${local}* (Orden *#${order.numero_orden}*).\n• Diagnóstico/Seña abonada: ${formatARS(order.sena)}\n• Presupuesto estimado: ${Number(order.presupuesto) > 0 ? formatARS(order.presupuesto) : 'A confirmar tras revisión'}\n• Plazo estimado: 24 a 72hs hábiles.\n\nPor favor respondé *OK* confirmando que recibiste y aceptás las condiciones del servicio del comprobante.`
    case 'Esperando aprobación':
      return `¡Hola ${clienteNombre}! Ya tenemos el diagnóstico de tu *${order.marca} ${order.modelo}* (Orden *#${order.numero_orden}*).\n• Presupuesto total: ${formatARS(order.presupuesto)}\n• Saldo descontando tu seña: ${formatARS(saldo)}${cr.diff > 0 ? ` (Crédito +${cr.pct}%: ${formatARS(cr.final)})` : ''}.\n¿Nos confirmás para avanzar con la reparación?`
    case 'Esperando repuesto':
      return `¡Hola ${clienteNombre}! Te avisamos desde *${local}* que tu *${order.marca} ${order.modelo}* (Orden *#${order.numero_orden}*) está en proceso: aguardamos el ingreso del repuesto para finalizar la reparación. Apenas esté listo te escribimos.`
    case 'En reparación':
      return `¡Hola ${clienteNombre}! Tu *${order.marca} ${order.modelo}* (Orden *#${order.numero_orden}*) está en mesa de reparación y control de calidad en *${local}*. Te avisamos ni bien esté listo para retirar.`
    case 'Listo para retirar':
      if (diasListo >= Math.max(1, diasAbandono - 5)) {
        return `¡Hola ${clienteNombre}! Te recordamos desde *${local}* que tu *${order.marca} ${order.modelo}* (Orden *#${order.numero_orden}*) está listo para retirar hace ${diasListo} días. Recordá que al cumplirse los ${diasAbandono} días rige la cláusula de abandono.\n${lineaEfectivo}\n${lineaCredito}\n¡Te esperamos!`
      }
      return `¡Hola ${clienteNombre}! ¡Buenas noticias! Tu *${order.marca} ${order.modelo}* (Orden *#${order.numero_orden}*) ya está *LISTO PARA RETIRAR* en *${local}*.\n${lineaEfectivo}\n${lineaCredito}\n¡Te esperamos!`
    case 'Entregado':
      return `¡Hola ${clienteNombre}! Gracias por confiar en *${local}*. Te enviamos el comprobante de entrega de tu *${order.marca} ${order.modelo}* (Orden *#${order.numero_orden}*). ¡Cualquier consulta estamos a disposición!`
    default:
      return `¡Hola ${clienteNombre}! Te escribimos desde *${local}* por tu orden *#${order.numero_orden}* (${order.marca} ${order.modelo}).`
  }
}
