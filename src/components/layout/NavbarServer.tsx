import { createClient } from '@/lib/supabase/server'
import { AppNavbar } from './AppNavbar'
import { connection } from 'next/server'

export async function NavbarServer() {
  await connection()
  const supabase = await createClient()
  const {
    data: { user }
  } = await supabase.auth.getUser()

  if (!user) return null

  let userName = user.email?.split('@')[0] || 'Usuario'
  let userRole = 'tecnico'
  let localNombre = 'CELLMEDICS'

  const [{ data: tecnico }, { data: config }] = await Promise.all([
    supabase.from('tecnicos').select('nombre, rol').eq('user_id', user.id).maybeSingle(),
    supabase.from('configuracion').select('local_nombre').eq('id', 1).maybeSingle()
  ])

  if (tecnico) {
    userName = tecnico.nombre
    userRole = tecnico.rol
  }
  if (config?.local_nombre) {
    localNombre = config.local_nombre
  }

  return (
    <AppNavbar
      userName={userName}
      userRole={userRole}
      localNombre={localNombre}
    />
  )
}
