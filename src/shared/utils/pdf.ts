import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

export type PdfColumn<T> = { header: string; value: (row: T) => string | number | null | undefined }
export type PdfSection = { heading?: string; head: string[]; body: Array<Array<string | number>> }

// A landscape A4 PDF: title, a line describing the filters, one or more tables, and page numbers.
export function downloadPdf({ filename, title, subtitle, sections,orientation = 'landscape' }: {
  filename: string
  title: string
  subtitle: string
  sections: PdfSection[]
  orientation?: 'landscape' | 'portrait'
}) {
  const doc = new jsPDF({ orientation, unit: 'pt', format: 'a4' })
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()

  doc.setFontSize(16)
  doc.setTextColor(20)
  doc.text(title, 40, 40)
  doc.setFontSize(9)
  doc.setTextColor(100)
  const lines = doc.splitTextToSize(subtitle, width - 80)
  doc.text(lines, 40, 58)

  let y = 58 + lines.length * 12 + 10
  for (const section of sections) {
    if (section.heading) {
      if (y > height - 90) { doc.addPage(); y = 40 }
      doc.setFontSize(11)
      doc.setTextColor(30)
      doc.text(section.heading, 40, y + 4)
      y += 12
    }
    autoTable(doc, {
      startY: y,
      head: [section.head],
      body: section.body,
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [20, 132, 95] },
      margin: { left: 40, right: 40, bottom: 36 },
    })
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 26
  }

  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    doc.setFontSize(8)
    doc.setTextColor(120)
    doc.text(`Page ${page} of ${pages}`, width - 40, height - 18, { align: 'right' })
  }
  doc.save(filename)
}

// One table, used by the audit log export.
export function downloadTablePdf<T>({ filename, title, subtitle, columns, rows }: {
  filename: string
  title: string
  subtitle: string
  columns: PdfColumn<T>[]
  rows: T[]
}) {
  downloadPdf({
    filename,
    title,
    subtitle,
    sections: [{ head: columns.map((column) => column.header), body: rows.map((row) => columns.map((column) => String(column.value(row) ?? ''))) }],
  })
}