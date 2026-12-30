// Inventory logic: ledger balances, batch eligibility, alerts and FEFO. All derived from InvTxn.
export const CENTRAL = "Central store"
export const DAY = 864e5

export type BatchLite = { id: string; itemId: string; lotNo: string; expiry: Date; status: string }

/** Why a batch cannot be used right now (empty array = usable). */
export function blockers(b: BatchLite, itemTests: string, holds: { analyte: string }[], now = new Date()) {
  const out: string[] = []
  if (b.status !== "AVAILABLE") out.push(`Batch status is ${b.status.replace(/_/g, " ").toLowerCase()}`)
  if (b.expiry.getTime() < now.getTime()) out.push("Batch is expired")
  const tests = itemTests.toLowerCase().split(",").map((s) => s.trim()).filter(Boolean)
  for (const h of holds) if (tests.includes(h.analyte.toLowerCase())) out.push(`QC hold active for ${h.analyte}`)
  return out
}

export const daysLeft = (expiry: Date, now = new Date()) => Math.ceil((expiry.getTime() - now.getTime()) / DAY)

/** First-expiry-first-out: earliest expiry first among usable batches. */
export const fefo = <T extends { expiry: Date }>(list: T[]) => [...list].sort((a, b) => a.expiry.getTime() - b.expiry.getTime())

export type Alert = { level: "critical" | "warning" | "info"; kind: string; text: string; href?: string }

export const BATCH_STATUS_LABEL: Record<string, string> = {
  PENDING_INSPECTION: "Pending inspection", QUARANTINED: "Quarantined", QC_PENDING: "QC verification pending",
  PENDING_ACCEPTANCE: "Awaiting acceptance", AVAILABLE: "Available", REJECTED: "Rejected", BLOCKED: "Blocked",
}
