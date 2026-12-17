// Builds downloadable PDF, Word and CSV files from one simple description:
//   { title, subtitle, filename, sections: [{ title, note?, head: [...], rows: [[...]] }] }
// A section with `registry: { areaColumn, checkColumns }` is drawn in the style of the paper field list: landscape
// pages, ticks where a cell says "Yes", and sub-totals of the area column brought and carried forward on each page.
// The PDF and Word libraries are loaded only when a download is requested.

const GREEN = [38, 92, 69]
const text = (value) => String(value ?? '').replace(/→/g, '->').replace(/\s+/g, ' ').trim()

function save(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const REGISTRY_ROWS_PER_PAGE = 28
// One line per row (long text is cut with ...), so every page holds the same number of rows.
const REGISTRY_WIDTHS = [26, 118, 106, 76, 46, 40, 40, 66, 80, 62, 62, 56]

function drawRegistry(pdf, autoTable, section, printed) {
  const { head, rows, registry } = section
  const margin = 28
  const pages = Math.max(1, Math.ceil(rows.length / REGISTRY_ROWS_PER_PAGE))
  const areaOf = (list) => list.reduce((sum, row) => sum + Number(row[registry.areaColumn] || 0), 0)
  const subtotal = (label, value) => [
    { content: label, colSpan: registry.areaColumn, styles: { halign: 'center', fontStyle: 'bold', fillColor: [232, 240, 226] } },
    { content: value.toFixed(2), styles: { halign: 'center', fontStyle: 'bold', fillColor: [232, 240, 226] } },
    { content: '', colSpan: head.length - registry.areaColumn - 1, styles: { fillColor: [232, 240, 226] } },
  ]
  let carried = 0
  for (let page = 0; page < pages; page += 1) {
    pdf.addPage('a4', 'landscape')
    const chunk = rows.slice(page * REGISTRY_ROWS_PER_PAGE, (page + 1) * REGISTRY_ROWS_PER_PAGE)
    const chunkArea = areaOf(chunk)
    const last = page === pages - 1
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(13)
    pdf.setTextColor(27, 58, 42)
    pdf.text(text(section.title).toUpperCase(), pdf.internal.pageSize.getWidth() / 2, 36, { align: 'center' })
    autoTable(pdf, {
      startY: 48,
      theme: 'grid',
      head: [head.map(text)],
      body: [
        ...(page > 0 ? [subtotal('SUB-TOTAL BROUGHT FORWARDED', carried)] : []),
        ...chunk.map((row) => row.map(text)),
        subtotal(last ? 'TOTAL' : 'SUB-TOTAL CARRIED FORWARDED', carried + chunkArea),
      ],
      margin: { left: margin, right: margin },
      styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 2.5, halign: 'center', valign: 'middle', overflow: 'ellipsize', lineColor: [120, 130, 124], lineWidth: 0.4, textColor: [30, 40, 35] },
      headStyles: { fillColor: GREEN, textColor: 255, fontStyle: 'bold' },
      columnStyles: Object.fromEntries(REGISTRY_WIDTHS.map((cellWidth, i) => [i, { cellWidth }])),
      didParseCell: ({ cell, section: part, column }) => {
        if (part === 'body' && registry.checkColumns.includes(column.index) && cell.raw === 'Yes') cell.text = ['']
      },
      didDrawCell: ({ cell, section: part, column }) => {
        if (part !== 'body' || !registry.checkColumns.includes(column.index) || cell.raw !== 'Yes') return
        const cx = cell.x + cell.width / 2
        const cy = cell.y + cell.height / 2
        pdf.setDrawColor(30, 40, 35)
        pdf.setLineWidth(1)
        pdf.lines([[3, 4], [7, -9]], cx - 5, cy, [1, 1], 'S')
      },
    })
    carried += chunkArea
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(9)
    pdf.setTextColor(27, 58, 42)
    pdf.text(`REGISTRY PAGE ${page + 1} OF ${pages}`, margin, pdf.internal.pageSize.getHeight() - 22)
    pdf.text(printed, pdf.internal.pageSize.getWidth() - margin, pdf.internal.pageSize.getHeight() - 22, { align: 'right' })
  }
}

export async function exportPdf(doc) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 40

  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(18)
  pdf.setTextColor(27, 58, 42)
  pdf.text(text(doc.title), margin, 52)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  pdf.setTextColor(111, 125, 114)
  const printed = `Date printed: ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`
  pdf.text(printed, margin, 70)

  let y = 94
  for (const section of doc.sections) {
    if (section.registry) {
      drawRegistry(pdf, autoTable, section, printed)
      y = null
      continue
    }
    if (y === null) { pdf.addPage('a4', 'portrait'); y = 52 }
    if (y > pdf.internal.pageSize.getHeight() - 110) { pdf.addPage(); y = 52 }
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(12)
    pdf.setTextColor(27, 58, 42)
    pdf.text(text(section.title), margin, y)
    if (section.note) {
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(9)
      pdf.setTextColor(111, 125, 114)
      pdf.text(text(section.note), margin, y + 13)
    }
    const body = section.rows.length ? section.rows.map((row) => row.map(text)) : [[{ content: 'No data.', colSpan: section.head.length }]]
    autoTable(pdf, {
      startY: y + (section.note ? 20 : 8),
      head: [section.head.map(text)],
      body,
      margin: { left: margin, right: margin },
      styles: { font: 'helvetica', fontSize: 9, cellPadding: 5, textColor: [45, 59, 51] },
      headStyles: { fillColor: GREEN, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [246, 249, 242] },
    })
    y = pdf.lastAutoTable.finalY + 26
  }

  const pages = pdf.getNumberOfPages()
  for (let i = 1; i <= pages; i += 1) {
    pdf.setPage(i)
    pdf.setFontSize(8)
    pdf.setTextColor(140, 150, 142)
    pdf.text(`AgriVista · Page ${i} of ${pages}`, pdf.internal.pageSize.getWidth() / 2, pdf.internal.pageSize.getHeight() - 22, { align: 'center' })
  }
  pdf.save(`${doc.filename}.pdf`)
}

export async function exportDocx(doc) {
  const { AlignmentType, BorderStyle, Document, HeadingLevel, Packer, PageOrientation, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, WidthType } = await import('docx')
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'DDE4D9' }
  const borders = { top: border, bottom: border, left: border, right: border }
  const landscape = doc.sections.some((s) => s.registry)
  // A4 (11906 x 16838) minus 1000 margin on each side, in twentieths of a point. Wide registry tables get landscape.
  const PAGE_WIDTH = landscape ? 14838 : 9906

  // Column widths follow the longest text in each column, so notes get room and numbers stay narrow.
  // Tables with only two or three columns stay compact instead of stretching across the page.
  const tableWidth = (section) => (section.head.length <= 3 ? 6800 : PAGE_WIDTH)
  function columnWidths(section) {
    const weights = section.head.map((heading, i) => Math.min(40, Math.max(11, heading.length + 4, ...section.rows.map((row) => text(row[i]).length))))
    const total = weights.reduce((sum, w) => sum + w, 0)
    return weights.map((w) => Math.round((tableWidth(section) * w) / total))
  }

  const cell = (value, width, { header = false } = {}) => new TableCell({
    borders,
    width: { size: width, type: WidthType.DXA },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    shading: header ? { type: ShadingType.CLEAR, color: 'auto', fill: '265C45' } : undefined,
    children: [new Paragraph({
      alignment: AlignmentType.LEFT,
      children: [new TextRun({ text: text(value), bold: header, color: header ? 'FFFFFF' : '2D3B33', size: 19, font: 'Calibri' })],
    })],
  })

  const children = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: text(doc.title), bold: true, color: '1B3A2A', font: 'Calibri' })] }),
  ]
  if (doc.subtitle) children.push(new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: text(doc.subtitle), color: '6F7D72', size: 20, font: 'Calibri' })] }))

  for (const section of doc.sections) {
    const widths = columnWidths(section)
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 280, after: 80 }, children: [new TextRun({ text: text(section.title), bold: true, color: '1B3A2A', font: 'Calibri' })] }))
    if (section.note) children.push(new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: text(section.note), color: '6F7D72', size: 18, font: 'Calibri' })] }))
    const rows = [new TableRow({ tableHeader: true, children: section.head.map((h, i) => cell(h, widths[i], { header: true })) })]
    if (section.rows.length === 0) rows.push(new TableRow({ children: [new TableCell({ borders, columnSpan: section.head.length, width: { size: tableWidth(section), type: WidthType.DXA }, children: [new Paragraph({ children: [new TextRun({ text: 'No data.', color: '6F7D72', size: 19, font: 'Calibri' })] })] })] }))
    for (const row of section.rows) rows.push(new TableRow({ children: row.map((value, i) => cell(value, widths[i])) }))
    children.push(new Table({
      width: { size: tableWidth(section), type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: widths,
      borders: { ...borders, insideHorizontal: border, insideVertical: border },
      rows,
    }))
  }

  const file = new Document({
    creator: 'AgriVista',
    title: text(doc.title),
    styles: { default: { document: { run: { font: 'Calibri', size: 21 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838, orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT }, margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } }, children }],
  })
  save(await Packer.toBlob(file), `${doc.filename}.docx`)
}

export function exportCsv(doc) {
  const cell = (value) => {
    const textValue = String(value ?? '')
    return /[",\n]/.test(textValue) ? `"${textValue.replace(/"/g, '""')}"` : textValue
  }
  const lines = [cell(doc.title)]
  if (doc.subtitle) lines.push(cell(doc.subtitle))
  lines.push('')
  for (const section of doc.sections) {
    lines.push(cell(section.title), section.head.map(cell).join(','))
    for (const row of section.rows) lines.push(row.map(cell).join(','))
    lines.push('')
  }
  save(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }), `${doc.filename}.csv`)
}

export const EXPORTERS = { pdf: exportPdf, docx: exportDocx, csv: async (doc) => exportCsv(doc) }
