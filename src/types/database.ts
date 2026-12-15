export type MedioPago = 'efectivo' | 'transferencia' | 'credito'

export type EstadoOrden =
  | 'Recibido'
  | 'En diagnóstico'
  | 'Esperando aprobación'
  | 'Esperando repuesto'
  | 'En reparación'
  | 'Listo para retirar'
  | 'Entregado'
  | 'Sin arreglo'
  | 'Abandonado'

export type RolUsuario = 'admin' | 'tecnico'

export interface Configuracion {
  id: number
  local_nombre: string
  local_direccion: string
  descuento_efectivo_productos: number
  recargo_credito_productos: number
  descuento_efectivo_reparaciones: number
  recargo_credito_reparaciones: number
  diagnostico_monto: number
  dias_alerta_taller: number
  dias_abandono: number
  condiciones_servicio: string
  updated_at: string
}

export interface Tecnico {
  id: string
  user_id: string | null
  nombre: string
  dni: string
  rol: RolUsuario
  activo: boolean
  created_at: string
}

export interface Cliente {
  id: string
  nombre: string
  telefono: string
  dni: string
  notas: string
  created_at: string
}

export interface Orden {
  id: string
  numero_orden: number
  cliente_id: string
  tecnico_id: string | null
  tecnico_nombre_snapshot: string
  marca: string
  modelo: string
  imei: string
  estado_fisico: string
  accesorios: string[]
  tipo_bateria_detalle: string
  patron: number[]
  pin: string
  diagnostico: string
  estado: EstadoOrden
  repuesto_desc: string
  costo_repuesto: number
  proveedor: string
  presupuesto: number
  sena: number
  abono_diagnostico: boolean
  pago_total: boolean
  medio_pago_final: MedioPago | null
  monto_cobrado_final: number
  firma_cliente_url: string | null
  fotos_urls: string[]
  fecha_recepcion: string
  fecha_listo: string | null
  fecha_retiro: string | null
  arca_facturado: boolean
  arca_tipo_cbte: string | null
  arca_nro_comprobante: string | null
  arca_cae: string | null
  arca_vto_cae: string | null
  created_at: string
  updated_at: string
  // Relación opcional cuando hacemos JOIN con clientes
  clientes?: Cliente
}

export interface Producto {
  id: string
  sku: string | null
  nombre: string
  categoria: string
  costo: number
  precio_venta: number
  stock: number
  stock_minimo: number
  activo: boolean
  created_at: string
  updated_at: string
}

export interface MovimientoCaja {
  id: string
  fecha: string
  tipo: 'ingreso' | 'egreso'
  categoria:
    | 'venta_mostrador'
    | 'reparacion_sena'
    | 'reparacion_saldo'
    | 'compra_repuesto'
    | 'gasto_local'
    | 'retiro'
    | 'otro'
  concepto: string
  monto: number
  medio_pago: MedioPago
  orden_id: string | null
  venta_id: string | null
  usuario_id: string | null
}
