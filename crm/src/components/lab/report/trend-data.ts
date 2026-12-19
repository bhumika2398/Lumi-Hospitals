// Trend rows and date text shared by the screen and the PDFs. Safe to import on the client.
export type Draw = {
  key: string
  at: string
  panel: string
  department: string
  testId: string | null
  results: { name: string; value: string; unit: string; ref: string; flag: string }[]
}

export type TrendPoint = { at: string; value: string; flag: string }
export type TrendRow = { id: string; panel: string; department: string; name: string; unit: string; ref: string; points: TrendPoint[]; change: number | null }

export const toNumber = (v: string) => (v.trim() ? Number(v.replace(/,/g, "")) : NaN)

/** hours = 0 keeps everything; otherwise only draws within that many hours of the latest one. */
export function trendData(draws: Draw[], hours = 0) {
  const latest = Math.max(0, ...draws.map((d) => +new Date(d.at)))
  const shown = hours ? draws.filter((d) => latest - +new Date(d.at) <= hours * 3_600_000) : draws
  const times = [...new Set(shown.map((d) => d.at.slice(0, 16)))].sort()
  const map = new Map<string, TrendRow>()
  for (const d of [...shown].sort((a, b) => a.at.localeCompare(b.at))) {
    for (const r of d.results) {
      const id = `${d.panel}|${r.name}`
      const row = map.get(id) ?? { id, panel: d.panel, department: d.department, name: r.name, unit: r.unit, ref: r.ref, points: [], change: null }
      const at = d.at.slice(0, 16)
      row.points = [...row.points.filter((p) => p.at !== at), { at, value: r.value, flag: r.flag }]
      map.set(id, row)
    }
  }
  const rows = [...map.values()].map((row) => {
    const n = row.points.map((p) => toNumber(p.value)).filter(Number.isFinite)
    return { ...row, change: n.length > 1 ? Math.round((n[n.length - 1] - n[n.length - 2]) * 100) / 100 : null }
  })
  return { rows, times, draws: shown }
}

export const flaggedRows = (rows: TrendRow[]) => rows.filter((r) => r.points.at(-1)?.flag !== "NORMAL")

export const flagLabel = (flag: string) => (flag === "LOW" ? "Low" : flag === "HIGH" ? "High" : flag === "CRITICAL" ? "Critical" : "")

/**
 * Trending: the latest value moved more than 10% from the previous one, or moved toward abnormal
 * (became abnormal, went further out, or is within a tenth of a limit and heading to it).
 */
export function isTrending(row: TrendRow) {
  const [prev, last] = row.points.slice(-2)
  if (!last) return false
  if (prev.flag === "NORMAL" && last.flag !== "NORMAL") return true
  const a = toNumber(prev.value)
  const b = toNumber(last.value)
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return false
  if (!a || Math.abs(b - a) / Math.abs(a) > 0.1) return true
  if (last.flag === "LOW") return b < a
  if (last.flag !== "NORMAL") return b > a
  const range = row.ref.replace(/,/g, "").match(/^\s*([\d.]+)\s*-\s*([\d.]+)\s*$/)
  if (!range) return false
  const [low, high] = [Number(range[1]), Number(range[2])]
  const edge = (high - low) / 10
  return (b > a && b >= high - edge) || (b < a && b <= low + edge)
}

const part = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleString("en-GB", { timeZone: "Asia/Kolkata", ...o })
/** 14th Dec, 2026 */
export function ordinalDate(value: string | Date) {
  const d = new Date(value)
  const day = Number(part(d, { day: "numeric" }))
  const suffix = day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th"
  return `${day}${suffix} ${part(d, { month: "short" })}, ${part(d, { year: "numeric" })}`
}
/** 14th Dec, 2026 04:46 pm */
export const ordinalStamp = (value: string | Date | null | undefined) =>
  value ? `${ordinalDate(value)} ${part(new Date(value), { hour: "2-digit", minute: "2-digit", hour12: true }).toLowerCase()}` : "-"
/** yyyy-mm-dd in Indian time */
export const istDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
export const dayRange = (day: string) => {
  const from = new Date(`${day}T00:00:00+05:30`)
  return { gte: from, lt: new Date(from.getTime() + 86_400_000) }
}
