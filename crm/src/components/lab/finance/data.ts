import "server-only"
import { prisma } from "@/lib/prisma"

// Shared reads for the laboratory finance pages. All money is lab money: bills linked to a LabOrder.

export const rs = (n: number) => `₹ ${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
export const istDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
export const dayText = (d: Date | string) => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" })
export const timeText = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
export const modeText = (m: string) => (m === "UPI" ? "UPI" : m.charAt(0) + m.slice(1).toLowerCase().replace("_", " "))
export const sum = <T>(list: T[], f: (x: T) => number) => list.reduce((s, x) => s + f(x), 0)

export const PRESETS = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["month", "This month"],
  ["lastmonth", "Last month"],
  ["year", "This year"],
] as const

export interface RangeParams {
  preset?: string
  from?: string
  to?: string
}
export interface Range {
  preset: string
  from: string
  to: string
  gte: Date
  lte: Date
}

const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
export const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))

export function readRange(sp: RangeParams, fallback = "month"): Range {
  const today = istDay(new Date())
  const month = `${today.slice(0, 8)}01`
  const lastEnd = shift(month, -1)
  const presets: Record<string, [string, string]> = {
    today: [today, today],
    yesterday: [shift(today, -1), shift(today, -1)],
    "7d": [shift(today, -6), today],
    "30d": [shift(today, -29), today],
    month: [month, today],
    lastmonth: [`${lastEnd.slice(0, 8)}01`, lastEnd],
    year: [`${today.slice(0, 4)}-01-01`, today],
  }
  const custom = !sp.preset && (isDay(sp.from) || isDay(sp.to))
  const preset = custom ? "custom" : sp.preset && presets[sp.preset] ? sp.preset : fallback
  const [from, to] = custom ? [isDay(sp.from) ? sp.from : presets[fallback][0], isDay(sp.to) ? sp.to : today] : presets[preset]
  return { preset, from, to, gte: new Date(`${from}T00:00:00+05:30`), lte: new Date(`${to}T23:59:59.999+05:30`) }
}

/** Lab orders with their bills (newest first). `range` filters on the billing date. */
export async function loadLabBills(range?: Range) {
  const orders = await prisma.labOrder.findMany({
    where: { billId: { not: null }, ...(range ? { createdAt: { gte: range.gte, lte: range.lte } } : {}) },
    include: { tests: true, patient: true },
    orderBy: { createdAt: "desc" },
  })
  const bills = await prisma.bill.findMany({ where: { id: { in: orders.map((o) => o.billId!) } } })
  const byId = new Map(bills.map((b) => [b.id, b]))
  return orders.flatMap((o) => {
    const b = byId.get(o.billId!)
    if (!b) return []
    return [
      {
        order: o,
        billId: b.id,
        billNo: b.billNumber,
        at: o.createdAt,
        patient: [o.patient.firstName, o.patient.lastName].filter(Boolean).join(" "),
        uhid: o.patient.uhid,
        phone: o.patient.phone,
        total: Number(b.totalAmount),
        discount: Number(b.discountAmount),
        net: Number(b.netAmount),
        paid: Number(b.amountPaid),
        due: b.status === "CANCELLED" || b.status === "REFUNDED" ? 0 : Number(b.balanceDue),
        status: b.status as string,
      },
    ]
  })
}
export type LabBill = Awaited<ReturnType<typeof loadLabBills>>[number]
export const live = (rows: LabBill[]) => rows.filter((r) => r.status !== "CANCELLED")

async function labBillIndex() {
  const orders = await prisma.labOrder.findMany({ where: { billId: { not: null } }, include: { patient: true } })
  return new Map(orders.map((o) => [o.billId!, o]))
}

/** Money received in the period against lab bills, whenever those bills were raised. */
export async function loadPayments(range: Range) {
  const index = await labBillIndex()
  const list = await prisma.payment.findMany({
    where: { billId: { in: [...index.keys()] }, status: { in: ["SUCCESS", "REFUNDED"] }, paidAt: { gte: range.gte, lte: range.lte } },
    include: { bill: true, receivedBy: true },
    orderBy: { paidAt: "desc" },
  })
  return list.map((p) => {
    const o = index.get(p.billId!)!
    return {
      id: p.id,
      at: p.paidAt,
      receipt: p.receiptNumber,
      billId: p.billId!,
      billNo: p.bill?.billNumber ?? "",
      patient: [o.patient.firstName, o.patient.lastName].filter(Boolean).join(" "),
      uhid: o.patient.uhid,
      method: p.method as string,
      reference: p.referenceNumber ?? "",
      by: p.receivedBy?.name ?? "—",
      amount: Number(p.amount),
    }
  })
}

export async function loadRefunds(range: Range) {
  const index = await labBillIndex()
  const list = await prisma.refund.findMany({
    where: { billId: { in: [...index.keys()] }, requestedAt: { gte: range.gte, lte: range.lte } },
    include: { bill: true, processedBy: true },
    orderBy: { requestedAt: "desc" },
  })
  return list.map((r) => {
    const o = index.get(r.billId!)!
    return {
      id: r.id,
      at: r.requestedAt,
      billNo: r.bill?.billNumber ?? "",
      patient: [o.patient.firstName, o.patient.lastName].filter(Boolean).join(" "),
      uhid: o.patient.uhid,
      reason: r.reason,
      method: r.method as string,
      status: r.status as string,
      by: r.processedBy?.name ?? "—",
      amount: Number(r.amount),
    }
  })
}

/** Laboratory expenses come from the Expense Management register (LabRecord kind "expenses"). */
export async function loadExpenses(range: Range) {
  const list = await prisma.labRecord.findMany({ where: { kind: "expenses" } })
  return list
    .map((r) => {
      const d = (r.data ?? {}) as Record<string, unknown>
      const text = (k: string) => String(d[k] ?? "")
      return {
        date: isDay(d.date) ? d.date : istDay(r.createdAt),
        category: text("category") || "Other",
        description: text("description"),
        paidTo: text("paidTo"),
        method: text("method"),
        status: text("status"),
        amount: Number(d.amount) || 0,
      }
    })
    .filter((e) => e.status !== "Cancelled" && e.date >= range.from && e.date <= range.to)
    .sort((a, b) => b.date.localeCompare(a.date))
}

export function groupSum<T>(list: T[], key: (x: T) => string, value: (x: T) => number) {
  const m = new Map<string, { count: number; amount: number }>()
  for (const x of list) {
    const k = key(x) || "—"
    const g = m.get(k) ?? { count: 0, amount: 0 }
    m.set(k, { count: g.count + 1, amount: g.amount + value(x) })
  }
  return [...m].map(([label, v]) => ({ label, ...v })).sort((a, b) => b.amount - a.amount)
}

/** Billed tests (cancelled ones left out). `price` is already net of concession. */
export const testLines = (rows: LabBill[]) => live(rows).flatMap((r) => r.order.tests.filter((t) => t.stage !== "CANCELLED").map((t) => ({ name: t.name, department: t.department, price: Number(t.price), outsourced: t.outsourced })))
