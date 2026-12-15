'use client'

import { Download } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useState } from 'react'
import { Loader2 } from 'lucide-react'

export function ExportBackupButton() {
  const supabase = createClient()
  const [exporting, setExporting] = useState(false)

  const handleExport = async () => {
    setExporting(true)
    try {
      // Solo traemos los productos activos (opcional, podés quitarlo si querés todos)
      const { data, error } = await supabase
        .from('productos')
        .select('nombre, categoria, sku, costo, precio_venta, stock, stock_minimo')
        .order('categoria', { ascending: true })
        .order('nombre', { ascending: true })

      if (error || !data) throw new Error('Error al obtener los datos')

      // Definimos las columnas exactas para el Excel
      const headers = [
        'nombre',
        'categoria',
        'sku',
        'costo',
        'precio_venta',
        'stock',
        'stock_minimo'
      ] as const

      // Generar contenido CSV separado por PUNTO Y COMA (;)
      const csvRows = [
        headers.join(';'), // Encabezados
        ...data.map(
          (row) =>
            headers
              .map((h) => {
                const val = row[h] ?? ''
                // Escapar comillas dobles y envolver en comillas
                return `"${String(val).replace(/"/g, '""')}"`
              })
              .join(';') // Separador
        )
      ]

      const csvContent = csvRows.join('\n')

      // BOM para que Excel detecte UTF-8 correctamente
      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `respaldo_productos_${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error al generar el respaldo')
    } finally {
      setExporting(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleExport}
      disabled={exporting}
      className="inline-flex items-center gap-2 bg-slate-700 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer"
    >
      {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
      {exporting ? 'Generando...' : 'Respaldo CSV'}
    </button>
  )
}
