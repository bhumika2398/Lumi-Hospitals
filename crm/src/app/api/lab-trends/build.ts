import "server-only"
import { rgb, type PDFFont, type PDFPage } from "pdf-lib"
import { BODY, LetterheadDoc, safe, wrapText } from "@/lib/pdf/letterhead"
import { loadTrends } from "@/components/lab/report/data"
import { flaggedRows, flagLabel, isTrending, toNumber, trendData, type TrendPoint, type TrendRow } from "@/components/lab/report/trend-data"

export const TREND_TYPES = ["v2", "compact", "report", "smart"] as const
export type TrendType = (typeof TREND_TYPES)[number]

const INK = rgb(0.08, 0.08, 0.1)
const MUTED = rgb(0.25, 0.25, 0.29)
const BAR = rgb(0.93, 0.94, 0.95)
const RED = rgb(0.78, 0.1, 0.12)
const PINK = rgb(0.99, 0.91, 0.91)
const BLUE = rgb(0.11, 0.3, 0.75)

const day = (at: string) => new Date(`${at}:00Z`).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "2-digit" })
const clock = (at: string) => new Date(`${at}:00Z`).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })

export async function buildLabTrends(patientId: string, opts: { type: TrendType; hours: number; letterhead: boolean; test?: string; upto?: number }): Promise<Uint8Array | null> {
  const data = await loadTrends(patientId)
  if (!data) return null
  const { patient: p } = data
  const draws = opts.test ? data.draws.filter((d) => d.panel === opts.test) : data.draws
  const all = trendData(draws, opts.hours)
  if (!all.rows.length) return null
  const times = opts.upto ? all.times.slice(-opts.upto) : all.times
  const rows = all.rows.filter((r) => r.points.some((x) => times.includes(x.at)))
  const flagged = flaggedRows(rows)

  const doc = await LetterheadDoc.create({ title: `Lab trends ${p.uhid}`, plain: !opts.letterhead })
  const { regular, bold } = doc.fonts
  let page!: PDFPage
  let y = 0
  const text = (s: string, x: number, yy: number, size = 9, font: PDFFont = regular, color = INK) => page.drawText(safe(s), { x, y: yy, size, font, color })
  const fit = (s: string, width: number, size: number, font: PDFFont = regular) => {
    let out = safe(s)
    if (font.widthOfTextAtSize(out, size) <= width) return out
    while (out.length > 1 && font.widthOfTextAtSize(`${out}..`, size) > width) out = out.slice(0, -1)
    return `${out}..`
  }
  const box = (x: number, yy: number, w: number, h: number, color = BAR) => page.drawRectangle({ x, y: yy, width: w, height: h, color })

  const name = `${p.firstName} ${p.lastName ?? ""}`.trim()
  // Patient ID, sex and age on one line; contact and referral on the next
  const [id, , sex, age, contact, referral] = data.about.map(([k, v]) => `${k} ${v}`)
  const about = [[id, sex, age], [contact, referral]].map((line) => line.join("     "))
  const TITLE: Record<TrendType, string> = { v2: "LUMI SMART REPORTS · LAB TRENDS", compact: "LAB TRENDS · COMPACT", report: "TRENDS REPORT", smart: "SMART REPORT · YOUR RESULTS AT A GLANCE" }
  const newPage = () => {
    page = doc.addPage().page
    y = BODY.top - 6
    text(TITLE[opts.type], BODY.x, y, 8.5, bold, MUTED)
    const span = `${times.length} draws · ${rows.length} parameters${opts.hours ? ` · last ${opts.hours} hours` : ""}`
    text(span, BODY.x + BODY.width - regular.widthOfTextAtSize(safe(span), 8), y, 8, regular, MUTED)
    y -= 18
    text(name, BODY.x, y, opts.type === "compact" ? 11 : 15, bold)
    y -= 13
    text(about[0], BODY.x, y, 9, bold)
    y -= 12
    text(about[1], BODY.x, y, 9, bold)
    y -= 8
    page.drawLine({ start: { x: BODY.x, y }, end: { x: BODY.x + BODY.width, y }, thickness: 1, color: INK })
    y -= 14
  }
  const room = (need: number, repeat?: () => void) => {
    if (y - need >= BODY.y + 4) return
    newPage()
    repeat?.()
  }
  const spark = (points: TrendPoint[], x: number, yy: number, w: number, h: number) => {
    const values = points.map((point) => toNumber(point.value))
    const nums = values.filter(Number.isFinite)
    if (!nums.length) return
    const min = Math.min(...nums)
    const range = Math.max(...nums) - min
    const pts = values
      .map((v, i) => ({ v, x: x + (values.length > 1 ? (i * w) / (values.length - 1) : w / 2), y: yy + (range ? ((v - min) / range) * h : h / 2), bad: points[i].flag !== "NORMAL" }))
      .filter((q) => Number.isFinite(q.v))
    page.drawLine({ start: { x, y: yy - 1 }, end: { x: x + w, y: yy - 1 }, thickness: 0.4, color: BAR })
    pts.forEach((q, i) => {
      if (i) page.drawLine({ start: { x: pts[i - 1].x, y: pts[i - 1].y }, end: { x: q.x, y: q.y }, thickness: 0.8, color: BLUE })
      page.drawCircle({ x: q.x, y: q.y, size: 1.4, color: q.bad ? RED : BLUE })
    })
  }
  const value = (r: TrendRow, at: string, x: number, width: number, size: number) => {
    const point = r.points.find((q) => q.at === at)
    const bad = !!point && point.flag !== "NORMAL"
    if (bad) box(x - 2, y - 3, width, size + 4, PINK)
    text(fit(point?.value ?? "-", width - 4, size, bad ? bold : regular), x, y, size, bad ? bold : regular, bad ? RED : INK)
  }
  const delta = (c: number | null) => (c === null ? "-" : c === 0 ? "same" : c > 0 ? `+${c}` : `${c}`)

  /** parameter x date table */
  const table = (list: TrendRow[], dates: string[], cfg: { size: number; line: number; ref: boolean; trend: boolean }) => {
    const nameW = cfg.ref ? 150 : 170
    const refW = cfg.ref ? 82 : 0
    const tailW = cfg.trend ? 90 : 40
    const colW = Math.min(70, (BODY.width - nameW - refW - tailW) / Math.max(1, dates.length))
    const xDate = BODY.x + nameW + refW
    const xTail = BODY.x + BODY.width - tailW
    const header = () => {
      box(BODY.x, y - (cfg.ref ? 13 : 5), BODY.width, cfg.ref ? 24 : 15)
      text("Parameter", BODY.x + 3, y, cfg.size, bold)
      if (cfg.ref) text("Reference / Unit", BODY.x + nameW, y, cfg.size, bold)
      dates.forEach((t, i) => {
        text(day(t), xDate + i * colW, y, cfg.size - 0.5, bold)
        if (cfg.ref) text(clock(t), xDate + i * colW, y - 9, cfg.size - 1, regular, MUTED)
      })
      text(cfg.trend ? "Trend   Change" : "Change", xTail, y, cfg.size, bold)
      y -= cfg.ref ? 26 : 17
    }
    room(60)
    header()
    let group = ""
    for (const r of list) {
      room(cfg.line * 2, header)
      if (r.panel !== group) {
        group = r.panel
        text(`${r.department}  -  ${r.panel}`, BODY.x + 3, y, cfg.size, bold, BLUE)
        y -= cfg.line
      }
      text(fit(r.name, nameW - 8, cfg.size), BODY.x + 3, y, cfg.size)
      if (cfg.ref) text(fit(`${r.ref} ${r.unit}`.trim() || "-", refW - 6, cfg.size - 1), BODY.x + nameW, y, cfg.size - 1, regular, MUTED)
      dates.forEach((t, i) => value(r, t, xDate + i * colW, colW - 2, cfg.size))
      if (cfg.trend) spark(r.points.filter((q) => dates.includes(q.at)), xTail, y - 2, 44, cfg.size)
      text(delta(r.change), xTail + (cfg.trend ? 52 : 0), y, cfg.size)
      y -= cfg.line
    }
    y -= 8
  }

  newPage()

  // tiles and the flagged list open every trend report
  const tiles: [string, number, boolean][] = [
    ["PARAMETERS", rows.length, false],
    ["FLAGGED", flagged.length, true],
    ["TRENDING", rows.filter(isTrending).length, true],
    ["PANELS", new Set(rows.map((r) => r.panel)).size, false],
    ["DRAWS", times.length, false],
  ]
  const w = (BODY.width - 24) / 5
  tiles.forEach(([label, count, hot], i) => {
    const x = BODY.x + i * (w + 6)
    box(x, y - 34, w, 40)
    text(hot ? `${count} ${label[0]}${label.slice(1).toLowerCase()}` : String(count), x + 7, y - 10, hot ? 11.5 : 14, bold, hot && count ? RED : INK)
    text(label, x + 7, y - 27, 7, regular, MUTED)
  })
  y -= 54
  text(`FLAGGED · ${flagged.length}`, BODY.x, y, 8, bold)
  y -= 15
  let chipX = BODY.x
  for (const f of flagged) {
    const last = f.points.at(-1)!
    const label = safe(`${flagLabel(last.flag)}: ${f.name} ${last.value} ${f.unit}`.trim())
    const width = bold.widthOfTextAtSize(label, 8) + 12
    if (chipX + width > BODY.x + BODY.width) { chipX = BODY.x; y -= 17 }
    room(20)
    box(chipX, y - 4, width, 14, PINK)
    text(label, chipX + 6, y, 8, bold, RED)
    chipX += width + 6
  }
  if (!flagged.length) text("All latest values are within range.", BODY.x, y, 8.5)
  y -= 24

  if (opts.type === "v2") {
    text("SAMPLE DRAW DATES", BODY.x, y, 8, bold)
    y -= 13
    times.slice(-12).forEach((t, i) => {
      const col = i % 4
      if (i && !col) y -= 12
      text(`D${i + 1}  ${day(t)} ${clock(t)}`, BODY.x + col * 120, y, 8.5)
    })
    y -= 20
    const recent = times.slice(-4)
    for (const department of [...new Set(rows.map((r) => r.department))]) {
      const list = rows.filter((r) => r.department === department && r.points.some((q) => recent.includes(q.at)))
      if (!list.length) continue
      room(80)
      text(department, BODY.x, y, 9.5, bold, BLUE)
      y -= 16
      table(list, recent, { size: 8.5, line: 17, ref: true, trend: true })
    }
  } else if (opts.type === "compact") {
    const recent = times.slice(-3)
    table(rows.filter((r) => r.points.some((q) => recent.includes(q.at))), recent, { size: 7.2, line: 10.5, ref: false, trend: false })
  } else if (opts.type === "report") {
    // every date, four columns to a table, newest first
    const newest = [...times].reverse()
    for (let i = 0; i < newest.length; i += 4) {
      const dates = newest.slice(i, i + 4)
      table(rows.filter((r) => r.points.some((q) => dates.includes(q.at))), dates, { size: 8.5, line: 14, ref: true, trend: false })
    }
  } else {
    const paragraph = (s: string, size = 9.5, font: PDFFont = regular, color = INK) => {
      for (const line of wrapText(s, font, size, BODY.width - 8)) {
        room(size * 1.6)
        text(line, BODY.x + 4, y, size, font, color)
        y -= size * 1.6
      }
    }
    paragraph(`${rows.length - flagged.length} of ${rows.length} latest results are within the reference range. ${flagged.length} need attention.`, 11, bold)
    y -= 8
    for (const [title, list] of [["Needs attention", flagged], ["Within range", rows.filter((r) => !flagged.includes(r))]] as const) {
      if (!list.length) continue
      room(40)
      paragraph(title, 10.5, bold, title === "Needs attention" ? RED : BLUE)
      for (const r of list) {
        const last = r.points.at(-1)!
        const word = last.flag === "LOW" ? "below the reference range" : last.flag === "HIGH" ? "above the reference range" : last.flag === "CRITICAL" ? "critically abnormal" : "within range"
        paragraph(`${r.name}: ${last.value} ${r.unit} - ${word}${r.ref ? ` (${r.ref})` : ""}${r.change ? `; changed ${delta(r.change)} since the previous test` : ""}.`)
      }
      y -= 8
    }
    paragraph("Please discuss these results with your doctor. This summary does not replace the signed laboratory report.", 8, regular, MUTED)
  }
  return doc.finish()
}
