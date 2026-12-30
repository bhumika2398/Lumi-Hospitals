import "server-only"
import { prisma } from "@/lib/prisma"
import { blockers, CENTRAL, daysLeft, type Alert } from "@/lib/lab/inventory"
import { DEFAULT_RULES, deriveQcStatus, type QcStatus } from "@/lib/lab/qc"

/** Stock per batch & location from the ledger. */
export async function stockRows() {
  const [batches, sums, holds] = await Promise.all([
    prisma.invBatch.findMany({ include: { item: true }, orderBy: { expiry: "asc" } }),
    prisma.invTxn.groupBy({ by: ["batchId", "location"], _sum: { delta: true } }),
    prisma.qcHold.findMany({ where: { releasedAt: null }, select: { analyte: true } }),
  ])
  const byBatch = new Map<string, Record<string, number>>()
  for (const s of sums) {
    const m = byBatch.get(s.batchId) ?? {}
    if (s._sum.delta) m[s.location] = s._sum.delta
    byBatch.set(s.batchId, m)
  }
  return batches.map((b) => {
    const locs = byBatch.get(b.id) ?? {}
    const total = Object.values(locs).reduce((a, n) => a + n, 0)
    return { batch: b, item: b.item, locations: locs, central: locs[CENTRAL] ?? 0, total, daysLeft: daysLeft(b.expiry), blockers: blockers(b, b.item.mappedTests, holds) }
  })
}
export type StockRow = Awaited<ReturnType<typeof stockRows>>[number]

/** Per item usable (AVAILABLE, not expired, not on hold) quantity. */
export function usableByItem(rows: StockRow[]) {
  const m = new Map<string, number>()
  for (const r of rows) if (!r.blockers.length) m.set(r.item.id, (m.get(r.item.id) ?? 0) + r.total)
  return m
}

export async function inventoryAlerts(): Promise<Alert[]> {
  const [rows, items, verifs, temps] = await Promise.all([
    stockRows(), prisma.invItem.findMany({ where: { active: true } }),
    prisma.qcVerification.count({ where: { status: { in: ["PENDING", "RECORDED"] } } }),
    prisma.invTempLog.findMany({ where: { deviation: true, createdAt: { gt: new Date(Date.now() - 7 * 864e5) } }, orderBy: { createdAt: "desc" }, take: 5 }),
  ])
  const usable = usableByItem(rows)
  const out: Alert[] = []
  for (const i of items) {
    const q = usable.get(i.id) ?? 0
    if (q <= i.minStock && (i.minStock > 0 || i.reorderLevel > 0)) out.push({ level: "critical", kind: "Low stock", text: `${i.name}: ${q} ${i.unit} usable (minimum ${i.minStock})` })
    else if (i.reorderLevel > 0 && q <= i.reorderLevel) out.push({ level: "warning", kind: "Reorder due", text: `${i.name}: ${q} ${i.unit} usable (reorder at ${i.reorderLevel}, order ${i.reorderQty})` })
  }
  for (const r of rows) {
    if (r.total <= 0) continue
    if (r.daysLeft < 0) out.push({ level: "critical", kind: "Expired", text: `${r.item.name} lot ${r.batch.lotNo}: ${r.total} ${r.item.unit} expired ${-r.daysLeft} day(s) ago` })
    else if (r.daysLeft <= r.item.nearExpiryDays) out.push({ level: "warning", kind: "Near expiry", text: `${r.item.name} lot ${r.batch.lotNo}: expires in ${r.daysLeft} day(s), ${r.total} ${r.item.unit} left` })
    if (r.batch.status === "QUARANTINED") out.push({ level: "warning", kind: "Quarantined", text: `${r.item.name} lot ${r.batch.lotNo} failed inspection` })
    if (r.batch.status !== "AVAILABLE" && r.blockers.some((b) => b.startsWith("QC hold")) ) out.push({ level: "critical", kind: "QC hold", text: `${r.item.name} lot ${r.batch.lotNo}: ${r.blockers.join("; ")}` })
    else if (r.batch.status === "AVAILABLE" && r.blockers.some((b) => b.startsWith("QC hold"))) out.push({ level: "critical", kind: "QC hold", text: `${r.item.name} lot ${r.batch.lotNo}: ${r.blockers.join("; ")}` })
  }
  if (verifs) out.push({ level: "info", kind: "QC verification", text: `${verifs} reagent lot(s) waiting for QC verification` })
  for (const t of temps) out.push({ level: "critical", kind: "Temperature", text: `${t.storage} read ${t.temp}°C on ${t.createdAt.toLocaleDateString("en-IN")}` })
  const rank = { critical: 0, warning: 1, info: 2 }
  return out.sort((a, b) => rank[a.level] - rank[b.level])
}

/** One row per analyte+instrument with its DERIVED status. */
export async function qcStatusBoard() {
  const [targets, results, reviews, holds, configs] = await Promise.all([
    prisma.qcTarget.findMany({ include: { lot: true } }),
    prisma.qcResult.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.qcReview.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.qcHold.findMany({ where: { releasedAt: null } }),
    prisma.qcConfig.findMany(),
  ])
  const keys = new Map<string, { analyte: string; instrument: string }>()
  for (const t of targets) keys.set(`${t.analyte}|${t.instrument}`, { analyte: t.analyte, instrument: t.instrument })
  const superseded = new Set(results.map((r) => r.supersedes).filter(Boolean))
  const lastReview = new Map<string, string>()
  for (const r of reviews) lastReview.set(r.resultId, r.decision)
  return [...keys.values()].map((k) => {
    const mine = results.filter((r) => r.analyte === k.analyte && r.instrument === k.instrument && !superseded.has(r.id))
    const latest = mine[mine.length - 1] ?? null
    const cfg = configs.find((c) => c.analyte === k.analyte && c.instrument === k.instrument) ?? configs.find((c) => c.analyte === k.analyte && c.instrument === "")
    const status: QcStatus = deriveQcStatus({
      latest, decision: (latest && (lastReview.get(latest.id) as "ACCEPT" | "REJECT" | "OVERRIDE")) || null,
      activeHold: holds.some((h) => h.analyte === k.analyte && h.instrument === k.instrument), frequencyHours: cfg?.frequencyHours ?? 24,
    })
    return { ...k, status, latest, count: mine.length, rules: (cfg?.rules ?? DEFAULT_RULES.join(",")) }
  })
}
