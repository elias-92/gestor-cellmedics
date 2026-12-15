import { Suspense } from 'react'
import { connection } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { Configuracion, Orden } from '@/types/database'
import { TableroClient } from '@/components/taller/TableroClient'

function getStartOfDayInArgentina(): Date {
  const now = new Date()

  // Obtener la fecha actual en Argentina (formato YYYY-MM-DD)
  const argentinaDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now)

  // Construir las 0:00 de ese día en hora de Argentina (UTC-3)
  return new Date(`${argentinaDate}T00:00:00-03:00`)
}

async function TableroLoader() {
  await connection()
  const supabase = await createClient()

  const startOfDay = getStartOfDayInArgentina()

  const [{ data: orders }, { data: config }, { data: cajaHoy }] = await Promise.all([
    supabase.from('ordenes').select('*, clientes(*)').order('numero_orden', { ascending: false }),
    supabase.from('configuracion').select('*').eq('id', 1).single(),
    supabase.from('movimientos_caja').select('monto, tipo').gte('fecha', startOfDay.toISOString())
  ])

  const ingresosHoy = (cajaHoy || [])
    .filter((m) => m.tipo === 'ingreso')
    .reduce((sum, m) => sum + (Number(m.monto) || 0), 0)

  return (
    <TableroClient
      orders={(orders as Orden[]) || []}
      config={config as Configuracion}
      ingresosHoy={ingresosHoy}
    />
  )
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto p-6 text-sm text-slate-500">
          Cargando tablero de CELLMEDICS...
        </div>
      }
    >
      <TableroLoader />
    </Suspense>
  )
}
