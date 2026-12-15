import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import type { Configuracion, Tecnico } from '@/types/database'
import { ConfiguracionClient } from '@/components/configuracion/ConfiguracionClient'
import { connection } from 'next/server'

async function ConfiguracionLoader() {
  await connection()
  const supabase = await createClient()

  const [{ data: config }, { data: tecnicos }] = await Promise.all([
    supabase.from('configuracion').select('*').eq('id', 1).single(),
    supabase
      .from('tecnicos')
      .select('*')
      .eq('activo', true)
      .order('created_at', { ascending: true })
  ])

  return (
    <ConfiguracionClient
      config={config as Configuracion}
      tecnicos={(tecnicos as Tecnico[]) || []}
    />
  )
}

export default function ConfiguracionPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto p-6 text-sm text-slate-500">
          Cargando configuración...
        </div>
      }
    >
      <ConfiguracionLoader />
    </Suspense>
  )
}
