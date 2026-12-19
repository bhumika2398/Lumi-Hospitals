// Shared row shape and helpers for the lab operations pages. Safe on client and server.

export interface OpRow {
  id: string
  orderId: string
  orderNo: string
  patientId: string
  uhid: string
  name: string
  age: string
  gender: string
  phone: string
  dob: string
  mrn: string
  nationalId: string
  sampleId: string
  sampleType: string
  test: string
  department: string
  stage: string
  organisation: string
  referrer: string
  patientType: string
  branch: string
  createdByName: string
  billId: string | null
  due: number
  emergency: boolean
  critical: boolean
  rerun: string | null
  outsourced: boolean
  instrument: string
  assignedTo: string
  rejectReason: string
  createdAt: string
  collectedAt: string | null
  receivedAt: string | null
  completedAt: string | null
  signedAt: string | null
  dispatchedAt: string | null
  printedAt: string | null
  tatLeft: number | null
  /** has results that can be submitted for approval, or a signed report to release */
  canSubmit: boolean
  /** keys of WORKLIST_FILTERS this test belongs to */
  lists: string[]
}

const TZ = "Asia/Kolkata"

/** 2026-12-14 in India time (sorts and compares as text) */
export const istDay = (d: string | Date) => new Date(d).toLocaleDateString("en-CA", { timeZone: TZ })

/** 14th Dec, 2026 */
export function dayLabel(d: string | Date) {
  const [y, m, day] = istDay(d).split("-").map(Number)
  const suffix = day % 100 >= 11 && day % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][day % 10] ?? "th")
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]
  return `${day}${suffix} ${month}, ${y}`
}

export const dateTime = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleString("en-IN", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }) : "-"

/** Patient id / name / accession number / national id / DOB (DDMMYYYY or DD/MM/YYYY) / order number / phone */
export function matches(r: OpRow, q: string) {
  const s = q.trim().toLowerCase().replace(/^#/, "")
  if (!s) return true
  const [y, m, d] = r.dob ? r.dob.split("-") : []
  const dob = y ? [`${d}${m}${y}`, `${d}/${m}/${y}`, `${d}-${m}-${y}`] : []
  return [r.uhid, r.name, r.sampleId, r.orderNo, r.nationalId, r.mrn, r.phone, ...dob].some((v) => v.toLowerCase().includes(s))
}

export const inRange = (d: string, from: string, to: string) => (!from || istDay(d) >= from) && (!to || istDay(d) <= to)

export const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort()

export function groupBy<T>(items: T[], key: (t: T) => string): [string, T[]][] {
  const map = new Map<string, T[]>()
  for (const i of items) {
    const k = key(i)
    const g = map.get(k)
    if (g) g.push(i)
    else map.set(k, [i])
  }
  return [...map.entries()]
}

/** Opens a printable table in a new window. False when the browser blocked it. */
export function printTable(title: string, head: string[], rows: string[][]) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)
  const w = window.open("", "_blank")
  if (!w) return false
  const tr = (cells: string[], tag: string) => `<tr>${cells.map((c) => `<${tag}>${esc(c)}</${tag}>`).join("")}</tr>`
  w.document.write(
    `<!doctype html><title>${esc(title)}</title><style>body{font:12px sans-serif;margin:16px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:4px 6px;text-align:left;vertical-align:top}h2{margin:0 0 4px}</style><h2>Lumi Hospital Laboratory</h2><p>${esc(title)} · ${esc(dateTime(new Date()))} · Rows: ${rows.length}</p><table><thead>${tr(head, "th")}</thead><tbody>${rows.map((r) => tr(r, "td")).join("")}</tbody></table>`,
  )
  w.document.close()
  w.focus()
  w.print()
  return true
}
