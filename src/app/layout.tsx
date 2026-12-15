import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Inter, JetBrains_Mono } from 'next/font/google'
import './globals.css'
import { NavbarServer } from '@/components/layout/NavbarServer'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter'
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono'
})

export const metadata: Metadata = {
  title: 'CELLMEDICS — Gestión de Taller y Mostrador',
  description: 'Sistema de órdenes de reparación, stock y ventas para CELLMEDICS.',
  icons: {
    icon: [{ url: '/favicon.ico', type: 'image/x-icon' }],
    shortcut: '/favicon.ico',
    apple: '/favicon.ico'
  }
}

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="es-AR"
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="font-sans bg-slate-50 text-slate-800 min-h-screen flex flex-col pb-20 md:pb-0 antialiased">
        <Suspense fallback={null}>
          <NavbarServer />
        </Suspense>
        <main className="flex-1 w-full">{children}</main>
      </body>
    </html>
  )
}
