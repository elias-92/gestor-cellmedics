import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import type { Configuracion, Tecnico } from '@/types/database'
import { NuevaOrdenForm } from '@/components/taller/NuevaOrdenForm'
import { connection } from 'next/server'

async function NuevaOrdenLoader() {
    await connection()
  const supabase = await createClient()

  const [
    {
      data: { user }
    },
    { data: config },
    { data: tecnicos }
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from('configuracion').select('*').eq('id', 1).single(),
    supabase
      .from('tecnicos')
      .select('*')
      .eq('activo', true)
      .order('created_at', { ascending: true })
  ])

  const techList = (tecnicos as Tecnico[]) || []
  const loggedTech = techList.find((t) => t.user_id === user?.id)
  const defaultTecnicoId = loggedTech?.id || techList[0]?.id || ''

  return (
    <NuevaOrdenForm
      config={config as Configuracion}
      tecnicos={techList}
      defaultTecnicoId={defaultTecnicoId}
    />
  )
}

export default function NuevaOrdenPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto p-6 text-sm text-slate-500">
          Cargando ficha de ingreso...
        </div>
      }
    >
      <NuevaOrdenLoader />
    </Suspense>
  )
}
