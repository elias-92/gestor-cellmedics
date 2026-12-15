import { jsPDF } from 'jspdf'

interface WarrantyData {
  numeroOrden: number
  clienteNombre: string
  clienteDni?: string
  equipoMarca: string
  equipoModelo: string
  repuestoDesc: string
  fechaEntrega: string
}

export function generateWarrantyPDF(data: WarrantyData) {
  const doc = new jsPDF()

  // Encabezado
  doc.setFontSize(20)
  doc.setFont('helvetica', 'bold')
  doc.text('CELLMEDICS', 105, 20, { align: 'center' })

  doc.setFontSize(12)
  doc.setFont('helvetica', 'normal')
  doc.text('Servicio Técnico Especializado', 105, 28, { align: 'center' })

  // Línea divisoria
  doc.setLineWidth(0.5)
  doc.line(20, 32, 190, 32)

  // Título del documento
  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.text('COMPROBANTE DE GARANTÍA', 105, 45, { align: 'center' })

  // Datos de la Orden
  doc.setFontSize(11)
  doc.setFont('helvetica', 'normal')
  doc.text(`Orden de Reparación: #${data.numeroOrden}`, 20, 60)
  doc.text(`Fecha de Entrega: ${data.fechaEntrega}`, 20, 67)

  // Datos del Cliente
  doc.setFont('helvetica', 'bold')
  doc.text('DATOS DEL CLIENTE', 20, 80)
  doc.setFont('helvetica', 'normal')
  doc.text(`Nombre: ${data.clienteNombre}`, 20, 87)
  if (data.clienteDni) {
    doc.text(`DNI: ${data.clienteDni}`, 20, 94)
  }

  // Datos del Equipo
  doc.setFont('helvetica', 'bold')
  doc.text('DATOS DEL EQUIPO', 20, 107)
  doc.setFont('helvetica', 'normal')
  doc.text(`Marca y Modelo: ${data.equipoMarca} ${data.equipoModelo}`, 20, 114)
  doc.text(`Repuesto / Reparación: ${data.repuestoDesc || 'Reparación general'}`, 20, 121)

  // Términos de Garantía
  doc.setFont('helvetica', 'bold')
  doc.text('TÉRMINOS Y CONDICIONES DE GARANTÍA', 20, 140)

  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')

  const terminos = [
    '1. La presente garantía cubre exclusivamente el repuesto cambiado o la mano de obra realizada en este servicio técnico por un período de 30 días corridos a partir de la fecha de entrega.',
    '2. La garantía NO CUBRE daños ocasionados por golpes, caídas, roturas de pantalla, exposición a líquidos (agua, humedad), ni el desgaste natural por el uso.',
    '3. La garantía NO CUBRE fallas ocasionadas por manipulación indebida, intentos de reparación por terceros, o uso de cargadores/adaptadores no originales.',
    '4. El equipo debe ser presentado para su revisión junto con este comprobante. Sin el mismo, la garantía queda invalidada.',
    '5. En caso de requerir una nueva reparación por falla cubierta por la garantía, el cliente no abonará costo alguno por el repuesto (sujeto a revisión técnica previa).'
  ]

  let y = 148
  terminos.forEach((termino) => {
    const splitText = doc.splitTextToSize(termino, 170)
    doc.text(splitText, 20, y)
    y += splitText.length * 5 + 2 // Ajustar el salto de línea
  })

  // Firmas
  y += 20
  doc.line(30, y, 90, y)
  doc.text('Firma del Cliente', 45, y + 5, { align: 'center' })

  doc.line(120, y, 180, y)
  doc.text('CELLMEDICS', 150, y + 5, { align: 'center' })

  // Guardar el archivo
  const filename = `Garantia_Orden_${data.numeroOrden}_${data.clienteNombre.replace(/\s+/g, '_')}.pdf`
  doc.save(filename)
}
