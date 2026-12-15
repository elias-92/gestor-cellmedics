'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutGrid, PlusCircle, ShoppingCart, Wallet, Settings, LogOut } from 'lucide-react'
import { logoutAction } from '@/app/login/actions'
import Image from 'next/image'

interface AppNavbarProps {
  userName: string
  userRole: string
}

const NAV_ITEMS = [
  { href: '/', label: 'Tablero', mobileLabel: 'Tablero', icon: LayoutGrid },
  { href: '/nueva-orden', label: 'Nueva Orden', mobileLabel: 'Ingreso', icon: PlusCircle },
  { href: '/mostrador', label: 'Mostrador', mobileLabel: 'Mostrador', icon: ShoppingCart },
  { href: '/caja', label: 'Caja', mobileLabel: 'Caja', icon: Wallet },
  { href: '/configuracion', label: 'Configuración', mobileLabel: 'Config', icon: Settings }
]

export function AppNavbar({ userName, userRole }: AppNavbarProps) {
  const pathname = usePathname()

  if (pathname.startsWith('/login')) return null

  const initials = userName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <>
      {/* HEADER SUPERIOR (PC + Tablet + Móvil) */}
      <header className="sticky top-0 z-40 bg-[#0a1628] text-white shadow-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Marca */}
          <Link
            href="/"
            className="flex items-center"
          >
            <Image
              src="/logo.webp"
              alt="Cellmedics Logo"
              width={120}
              height={80}
              className="object-contain w-full h-full"
            />
          </Link>

          {/* Navegación Desktop */}
          <nav className="hidden md:flex items-center gap-1.5 bg-[#0f213d] p-1 rounded-xl border border-slate-700/60">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition flex items-center gap-2 ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              )
            })}
          </nav>

          {/* Usuario + Cerrar Sesión */}
          <div className="flex items-center gap-2.5">
            <div className="hidden lg:flex items-center gap-2 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700/70">
              <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold">
                {initials || 'CM'}
              </div>
              <div className="text-xs leading-tight">
                <div className="font-semibold text-slate-100">{userName}</div>
                <div className="text-[10px] text-emerald-400 capitalize">
                  {userRole === 'admin' ? 'Dueño / Admin' : 'Técnico'}
                </div>
              </div>
            </div>

            <form action={logoutAction}>
              <button
                type="submit"
                title="Cerrar sesión"
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-red-600/90 text-slate-300 hover:text-white border border-slate-700/70 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* BARRA INFERIOR MÓVIL */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 shadow-lg flex items-center justify-around px-1.5 py-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1.5 px-3 rounded-xl text-[11px] transition ${
                isActive ? 'font-bold text-blue-600 bg-blue-50' : 'font-semibold text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              {item.mobileLabel}
            </Link>
          )
        })}
      </nav>
    </>
  )
}
