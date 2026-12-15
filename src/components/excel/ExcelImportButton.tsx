'use client'

import * as XLSX from 'xlsx'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Loader2, Upload } from 'lucide-react'

export function ExcelImportButton({ onSuccess }: { onSuccess: () => void }) {
  const supabase = createClient()
  const [importing, setImporting] = useState(false)

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setImporting(true)
    try {
      const arrayBuffer = await file.arrayBuffer()
      const workbook = XLSX.read(arrayBuffer, { type: 'array' })
      const sheet = workbook.Sheets[workbook.SheetNames[0]]

      // Convertir a JSON, defval: null conserva las celdas vacías
      const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null })

      // Mapear y validar: las columnas del Excel deben corresponder a los campos de la tabla
      // Suponiendo que los encabezados del Excel son: nombre, categoria, costo, precio_venta, stock, stock_minimo
      const records = jsonData.map((row) => ({
        nombre: row.nombre || row.Nombre,
        categoria: row.categoria || row.Categoria || 'Sin categoría',
        costo: Number(row.costo || row.Costo || 0),
        precio_venta: Number(row.precio_venta || row['Precio Venta'] || 0),
        stock: Number(row.stock || row.Stock || 0),
        stock_minimo: Number(row.stock_minimo || row['Stock Mínimo'] || 0),
        sku: row.sku || row.SKU || null,
        activo: true
      }))

      // Insertar en lotes de 500 para evitar timeouts
      const BATCH_SIZE = 500
      for (let i = 0; i < records.length; i += BATCH_SIZE) {
        const batch = records.slice(i, i + BATCH_SIZE)
        const { error } = await supabase.from('productos').upsert(batch, {
          onConflict: 'sku', // Si el SKU ya existe, actualizar
          ignoreDuplicates: false
        })
        if (error) throw error
      }

      onSuccess()
    } catch (err) {
      console.error('Error al importar:', err)
      alert('Error al importar el archivo. Verificá el formato.')
    } finally {
      setImporting(false)
      e.target.value = '' // Limpiar input
    }
  }

  return (
    <label
      className={`inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer ${importing ? 'opacity-60' : ''}`}
    >
      {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
      {importing ? 'Importando...' : 'Importar Excel'}
      <input
        type="file"
        accept=".xlsx, .xls"
        className="hidden"
        disabled={importing}
        onChange={handleFile}
      />
    </label>
  )
}
