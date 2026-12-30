import "server-only"
import { prisma } from "@/lib/prisma"
import { writeAudit } from "@/lib/lab/audit"
import { stockRows } from "@/lib/lab/inv-queries"

const OPEN = ["REQUESTED", "APPROVED", "ORDERED", "PARTIAL"]
export const SYSTEM = "System (auto)"

/** When usable stock of an item falls to its reorder level and nothing is already on order, raise a purchase request. */
export async function autoReorder(itemId: string) {
  const item = await prisma.invItem.findUnique({ where: { id: itemId } })
  if (!item || !item.active || item.reorderLevel <= 0 || item.reorderQty <= 0) return null
  if (await prisma.invPurchase.count({ where: { itemId, status: { in: OPEN } } })) return null
  const rows = (await stockRows()).filter((r) => r.item.id === itemId && !r.blockers.length)
  const usable = rows.reduce((a, r) => a + r.total, 0)
  if (usable > item.reorderLevel) return null
  const count = await prisma.invPurchase.count()
  const p = await prisma.invPurchase.create({ data: {
    prNumber: `PR-${String(count + 1).padStart(5, "0")}`, itemId, quantity: item.reorderQty, department: item.department,
    justification: `Auto reorder: ${usable} ${item.unit} usable, reorder level ${item.reorderLevel}`, requestedBy: SYSTEM,
  } })
  await writeAudit(prisma, { module: "INVENTORY", action: "PR_AUTO_RAISED", entity: "InvPurchase", entityId: p.id, actor: SYSTEM, detail: `${p.prNumber} ${item.name} qty ${item.reorderQty}` })
  return p
}

/** A control run on a new reagent lot fills in that lot's pending QC verification. The lab head still decides. */
export async function autoVerify(args: { reagentBatchId: string | null; analyte: string; instrument: string; lotId: string; observed: number; sdi: number; violations: string; material: string; operator: string }) {
  if (!args.reagentBatchId) return null
  const v = await prisma.qcVerification.findFirst({ where: { batchId: args.reagentBatchId, status: "PENDING" } })
  if (!v || (v.analyte && v.analyte.toLowerCase() !== args.analyte.toLowerCase())) return null
  const verdict = args.violations ? `BROKE ${args.violations}` : "within limits"
  await prisma.qcVerification.update({ where: { id: v.id }, data: {
    status: "RECORDED", analyte: args.analyte, instrument: args.instrument, lotId: args.lotId, recordedBy: `${SYSTEM} · run by ${args.operator}`,
    observation: `Auto-recorded from QC run: ${args.material} ${args.analyte} observed ${args.observed} (SDI ${args.sdi.toFixed(2)}), ${verdict}`,
  } })
  await writeAudit(prisma, { module: "QC", action: "VERIFICATION_AUTO_RECORDED", entity: "QcVerification", entityId: v.id, actor: SYSTEM, detail: `${args.analyte} SDI ${args.sdi.toFixed(2)} ${verdict}` })
  return v
}
