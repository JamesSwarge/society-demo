import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { BHAVIK_RIVERSIDE, buildXlsx, registerTables, type PaymentRegister } from '@opensociety/shared'

const fileBase = (r: PaymentRegister) => `bhavik-riverside-payments-${r.from}-to-${r.to}`
const stamp = () => new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export function registerXlsxFile(register: PaymentRegister): File {
  const { byYear, byMonth } = registerTables(register)
  const bytes = buildXlsx([{ name: 'By year', rows: byYear }, { name: 'By month', rows: byMonth }])
  return new File([new Uint8Array(bytes)], `${fileBase(register)}.xlsx`, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

// A landscape A4 PDF of the by-year summary: one line per flat, so it fits on
// one or two pages and reads well on a phone when shared on WhatsApp.
export async function registerPdfFile(register: PaymentRegister): Promise<File> {
  const { byYear } = registerTables(register)
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const W = 842, H = 595, M = 28
  const header = byYear[0].map(String)
  const fixed = { flat: 46, wing: 30, oneTime: 52, money: 64 }
  const yearCols = header.length - 7
  const yearWidth = Math.max(30, (W - 2 * M - fixed.flat - fixed.wing - fixed.oneTime - 3 * fixed.money) / Math.max(yearCols, 1))
  const widths = [fixed.flat, fixed.wing, ...Array(yearCols).fill(yearWidth), fixed.oneTime, fixed.money, fixed.money, fixed.money]
  const size = yearCols > 14 ? 6.5 : 8
  const rowH = size + 7

  let page = pdf.addPage([W, H])
  let y = H - M
  const text = (value: string, x: number, yy: number, f = font, s = size, color = rgb(0, 0, 0)) =>
    page.drawText(value.replace(/[^\x20-\x7e]/g, ''), { x, y: yy, size: s, font: f, color })

  const title = () => {
    text(`${BHAVIK_RIVERSIDE.name} - maintenance payment register`, M, y, bold, 14); y -= 18
    text(`Months ${register.from} to ${register.to}. Year columns show months paid / months billed. Amounts in rupees. Generated ${stamp()}.`, M, y, font, 8, rgb(0.35, 0.35, 0.35)); y -= 16
  }
  const row = (cells: (string | number)[], isHeader: boolean, shade: boolean) => {
    if (y < M + rowH) { page = pdf.addPage([W, H]); y = H - M; row(header, true, false) }
    if (shade) page.drawRectangle({ x: M, y: y - 3, width: W - 2 * M, height: rowH, color: rgb(0.95, 0.95, 0.95) })
    let x = M
    cells.forEach((cell, i) => {
      const value = typeof cell === 'number' ? cell.toLocaleString('en-IN') : cell
      const f = isHeader || i === 0 ? bold : font
      const right = typeof cell === 'number'
      const w = f.widthOfTextAtSize(value, size)
      text(value, right ? x + widths[i] - w - 3 : x + 2, y, f, size, !isHeader && value.startsWith('0/') ? rgb(0.75, 0.1, 0.1) : rgb(0, 0, 0))
      x += widths[i]
    })
    y -= rowH
  }

  title()
  row(header, true, false)
  byYear.slice(1).forEach((cells, i) => row(cells, i === byYear.length - 2, i % 2 === 1))
  return new File([new Uint8Array(await pdf.save())], `${fileBase(register)}.pdf`, { type: 'application/pdf' })
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

// Short text summary for WhatsApp / email messages.
export function registerSummaryText(register: PaymentRegister, portalUrl: string): string {
  const inr = (p: number) => `Rs ${(p / 100).toLocaleString('en-IN')}`
  const owing = register.rows.filter((r) => r.due > 0).length
  return [
    `${BHAVIK_RIVERSIDE.name} maintenance payment register (${register.from} to ${register.to})`,
    `Collected: ${inr(register.totals.paid)} of ${inr(register.totals.billed)}`,
    `Outstanding: ${inr(register.totals.due)} across ${owing} of ${register.rows.length} flats`,
    `Full report: ${portalUrl}`,
  ].join('\n')
}

// Phones: open the share sheet with the PDF attached (WhatsApp, Gmail...).
// Returns false where the browser cannot share files, so callers can fall back.
export async function shareFile(file: File, text: string): Promise<boolean> {
  const data = { files: [file], title: file.name, text }
  if (typeof navigator === 'undefined' || !navigator.canShare?.(data)) return false
  try {
    await navigator.share(data)
  } catch (error) {
    if ((error as Error).name !== 'AbortError') throw error
  }
  return true
}

export const whatsappLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`
export const emailLink = (subject: string, body: string) =>
  `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
