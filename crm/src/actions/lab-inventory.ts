"use server"

import { prisma } from "@/lib/prisma"
import { writeAudit } from "@/lib/lab/audit"
import { blockers, CENTRAL } from "@/lib/lab/inventory"
import { autoReorder } from "@/lib/lab/automation"
import { clip, DENIED, HEAD_ONLY, labActor, num, refreshLab, type Result } from "@/lib/lab/guard"

type F = Record<string, unknown>
const who = (u: { name: string }) => u.name
const pad = (n: number) => String(n).padStart(5, "0")

async function balance(batchId: string, location?: string) {
  const a = await prisma.invTxn.aggregate({ where: { batchId, ...(location ? { location } : {}) }, _sum: { delta: true } })
  return a._sum.delta ?? 0
}
async function holdsFor() {
  return prisma.qcHold.findMany({ where: { releasedAt: null }, select: { analyte: true } })
}

// ── Item master & suppliers (lab head) ─────────────────────────────────
export async function saveItem(f: F): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const code = clip(f.code, 30).toUpperCase(), name = clip(f.name, 120)
  if (!code || !name) return { error: "Item code and name are required" }
  const data = {
    name, category: clip(f.category, 40) || "Reagent", manufacturer: clip(f.manufacturer, 80), catalogNo: clip(f.catalogNo, 60),
    packSize: clip(f.packSize, 40), unit: clip(f.unit, 20) || "units",
    minStock: Math.max(0, num(f.minStock) || 0), reorderLevel: Math.max(0, num(f.reorderLevel) || 0), reorderQty: Math.max(0, num(f.reorderQty) || 0),
    storage: clip(f.storage, 60), tempMin: Number.isFinite(num(f.tempMin)) ? num(f.tempMin) : null, tempMax: Number.isFinite(num(f.tempMax)) ? num(f.tempMax) : null,
    department: clip(f.department, 60), mappedTests: clip(f.mappedTests, 200), requiresQc: f.requiresQc === true || f.requiresQc === "yes",
    nearExpiryDays: Math.max(1, num(f.nearExpiryDays) || 30),
  }
  const item = await prisma.invItem.upsert({ where: { code }, create: { code, ...data }, update: data })
  await writeAudit(prisma, { module: "INVENTORY", action: "ITEM_SAVED", entity: "InvItem", entityId: item.id, actor: who(u), detail: `${code} ${name}` })
  refreshLab()
  return { id: item.id }
}

export async function saveSupplier(f: F): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const name = clip(f.name, 120)
  if (!name) return { error: "Supplier name is required" }
  const s = await prisma.invSupplier.create({ data: { name, contact: clip(f.contact, 80), phone: clip(f.phone, 30), email: clip(f.email, 80) } })
  await writeAudit(prisma, { module: "INVENTORY", action: "SUPPLIER_ADDED", entity: "InvSupplier", entityId: s.id, actor: who(u), detail: name })
  refreshLab()
  return { id: s.id }
}

// ── Purchase management ────────────────────────────────────────────────
export async function requestPurchase(f: F): Promise<Result> {
  const u = await labActor()
  if (!u) return { error: DENIED }
  const quantity = Math.floor(num(f.quantity))
  if (!f.itemId || !(quantity > 0)) return { error: "Choose an item and a quantity above zero" }
  const count = await prisma.invPurchase.count()
  const p = await prisma.invPurchase.create({
    data: { prNumber: `PR-${pad(count + 1)}`, itemId: String(f.itemId), quantity, department: clip(f.department, 60), requiredBy: clip(f.requiredBy, 20), justification: clip(f.justification, 300), requestedBy: who(u) },
  })
  await writeAudit(prisma, { module: "INVENTORY", action: "PR_RAISED", entity: "InvPurchase", entityId: p.id, actor: who(u), detail: `${p.prNumber} qty ${quantity}` })
  refreshLab()
  return { id: p.id }
}

export async function decidePurchase(id: string, approve: boolean): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const p = await prisma.invPurchase.findUnique({ where: { id } })
  if (!p || p.status !== "REQUESTED") return { error: "This request is no longer waiting for approval" }
  await prisma.invPurchase.update({ where: { id }, data: { status: approve ? "APPROVED" : "REJECTED", approvedBy: who(u) } })
  await writeAudit(prisma, { module: "INVENTORY", action: approve ? "PR_APPROVED" : "PR_REJECTED", entity: "InvPurchase", entityId: id, actor: who(u), detail: p.prNumber })
  refreshLab()
  return {}
}

export async function placeOrder(id: string, f: F): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const p = await prisma.invPurchase.findUnique({ where: { id } })
  if (!p || p.status !== "APPROVED") return { error: "Only approved requests can be ordered" }
  if (!f.supplierId) return { error: "Choose a supplier" }
  const poNumber = `PO-${p.prNumber.slice(3)}`
  await prisma.invPurchase.update({ where: { id }, data: { status: "ORDERED", supplierId: String(f.supplierId), poNumber, unitPrice: Math.max(0, num(f.unitPrice) || 0) } })
  await writeAudit(prisma, { module: "INVENTORY", action: "PO_PLACED", entity: "InvPurchase", entityId: id, actor: who(u), detail: poNumber })
  refreshLab()
  return {}
}

// ── Goods receipt → inspection → (QC verification) → acceptance ────────
export async function receiveGoods(f: F): Promise<Result> {
  const u = await labActor()
  if (!u) return { error: DENIED }
  const qty = Math.floor(num(f.quantity)), lotNo = clip(f.lotNo, 60), expiry = new Date(String(f.expiry))
  if (!f.itemId || !lotNo || !(qty > 0) || isNaN(expiry.getTime())) return { error: "Item, lot number, quantity and expiry date are required" }
  const dup = await prisma.invBatch.findFirst({ where: { itemId: String(f.itemId), lotNo } })
  if (dup) return { error: "This lot number is already recorded for the item" }
  const purchaseId = f.purchaseId ? String(f.purchaseId) : null
  const batch = await prisma.invBatch.create({
    data: { itemId: String(f.itemId), purchaseId, lotNo, qtyReceived: qty, expiry, receivedBy: who(u), location: CENTRAL },
  })
  await prisma.invTxn.create({ data: { batchId: batch.id, type: "RECEIPT", location: CENTRAL, delta: qty, reference: purchaseId ?? "", createdBy: who(u), idempotencyKey: `receipt:${batch.id}` } })
  if (purchaseId) {
    const p = await prisma.invPurchase.findUnique({ where: { id: purchaseId } })
    if (p) {
      const received = p.receivedQty + qty
      await prisma.invPurchase.update({ where: { id: p.id }, data: { receivedQty: received, status: received >= p.quantity ? "RECEIVED" : "PARTIAL" } })
    }
  }
  await writeAudit(prisma, { module: "INVENTORY", action: "GOODS_RECEIVED", entity: "InvBatch", entityId: batch.id, actor: who(u), detail: `lot ${lotNo} qty ${qty} exp ${expiry.toISOString().slice(0, 10)}` })
  refreshLab()
  return { id: batch.id }
}

export async function inspectBatch(id: string, f: F): Promise<Result> {
  const u = await labActor()
  if (!u) return { error: DENIED }
  const b = await prisma.invBatch.findUnique({ where: { id }, include: { item: true } })
  if (!b || !["PENDING_INSPECTION", "QUARANTINED"].includes(b.status)) return { error: "This batch is not waiting for inspection" }
  const c = { packagingOk: f.packagingOk === true, quantityOk: f.quantityOk === true, labelOk: f.labelOk === true, docsOk: f.docsOk === true, tempOk: f.tempOk === true }
  const pass = Object.values(c).every(Boolean)
  const note = clip(f.note, 300)
  if (!pass && !note) return { error: "Add a note explaining the failed check" }
  const next = !pass ? "QUARANTINED" : b.item.requiresQc ? "QC_PENDING" : "PENDING_ACCEPTANCE"
  await prisma.invBatch.update({ where: { id }, data: { ...c, inspectNote: note, inspectedBy: who(u), inspectedAt: new Date(), status: next } })
  if (next === "QC_PENDING") {
    const analyte = b.item.mappedTests.split(",")[0]?.trim() ?? ""
    await prisma.qcVerification.create({ data: { batchId: id, analyte } })
  }
  await writeAudit(prisma, { module: "INVENTORY", action: pass ? "INSPECTION_PASSED" : "INSPECTION_FAILED", entity: "InvBatch", entityId: id, actor: who(u), detail: `${b.lotNo} → ${next}${note ? ` (${note})` : ""}` })
  refreshLab()
  return {}
}

/** Lab head: accept (non-QC items) or reject/block a batch. QC items are accepted through verification. */
export async function decideBatch(id: string, accept: boolean, reason: string): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const b = await prisma.invBatch.findUnique({ where: { id } })
  if (!b) return { error: "Batch not found" }
  reason = clip(reason, 300)
  if (accept) {
    if (b.status !== "PENDING_ACCEPTANCE") return { error: "Only inspected batches that need no QC check can be accepted here" }
    await prisma.invBatch.update({ where: { id }, data: { status: "AVAILABLE", acceptedBy: who(u), acceptedAt: new Date() } })
  } else {
    if (!reason) return { error: "A reason is required" }
    if (b.status === "REJECTED") return { error: "Already rejected" }
    const left = await balance(id)
    await prisma.invBatch.update({ where: { id }, data: { status: "REJECTED", rejectReason: reason, acceptedBy: who(u), acceptedAt: new Date() } })
    if (left !== 0) await prisma.invTxn.create({ data: { batchId: id, type: "REVERSAL", location: CENTRAL, delta: -left, reason, createdBy: who(u) } })
  }
  await writeAudit(prisma, { module: "INVENTORY", action: accept ? "BATCH_ACCEPTED" : "BATCH_REJECTED", entity: "InvBatch", entityId: id, actor: who(u), detail: `${b.lotNo} ${reason}` })
  refreshLab()
  return {}
}

/** Recall / expiry / safety: block an available batch. Past usage stays traceable. */
export async function blockBatch(id: string, reason: string): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  reason = clip(reason, 300)
  if (!reason) return { error: "A reason is required" }
  const b = await prisma.invBatch.findUnique({ where: { id } })
  if (!b || b.status === "BLOCKED") return { error: "Batch not found or already blocked" }
  await prisma.invBatch.update({ where: { id }, data: { status: "BLOCKED", rejectReason: reason } })
  await writeAudit(prisma, { module: "INVENTORY", action: "BATCH_BLOCKED", entity: "InvBatch", entityId: id, actor: who(u), detail: `${b.lotNo} ${reason}` })
  refreshLab()
  return {}
}

// ── Stock movement: issue to department, consumption, wastage, return ──
export async function issueStock(f: F): Promise<Result> {
  const u = await labActor()
  if (!u) return { error: DENIED }
  const qty = Math.floor(num(f.quantity)), to = clip(f.department, 60)
  if (!f.batchId || !to || !(qty > 0)) return { error: "Batch, department and quantity are required" }
  const b = await prisma.invBatch.findUnique({ where: { id: String(f.batchId) }, include: { item: true } })
  if (!b) return { error: "Batch not found" }
  const bl = blockers(b, b.item.mappedTests, await holdsFor())
  if (bl.length) return { error: `Cannot issue: ${bl.join("; ")}` }
  if ((await balance(b.id, CENTRAL)) < qty) return { error: "Not enough stock in the central store" }
  await prisma.invTxn.createMany({ data: [
    { batchId: b.id, type: "ISSUE", location: CENTRAL, delta: -qty, reference: to, createdBy: who(u) },
    { batchId: b.id, type: "TRANSFER", location: to, delta: qty, reference: CENTRAL, createdBy: who(u) },
  ] })
  await autoReorder(b.itemId)
  await writeAudit(prisma, { module: "INVENTORY", action: "STOCK_ISSUED", entity: "InvBatch", entityId: b.id, actor: who(u), detail: `${b.lotNo} ${qty} → ${to}` })
  refreshLab()
  return {}
}

export async function recordUsage(f: F, kind: "CONSUMPTION" | "WASTAGE" | "RETURN"): Promise<Result> {
  const u = await labActor()
  if (!u) return { error: DENIED }
  const qty = Math.floor(num(f.quantity)), loc = clip(f.location, 60)
  if (!f.batchId || !loc || !(qty > 0)) return { error: "Batch, location and quantity are required" }
  const b = await prisma.invBatch.findUnique({ where: { id: String(f.batchId) }, include: { item: true } })
  if (!b) return { error: "Batch not found" }
  if (kind === "CONSUMPTION") {
    const bl = blockers(b, b.item.mappedTests, await holdsFor())
    if (bl.length) return { error: `Cannot use this batch: ${bl.join("; ")}` }
  }
  if (kind === "WASTAGE" && !clip(f.reason)) return { error: "A reason is required for wastage" }
  if (kind !== "RETURN" && (await balance(b.id, loc)) < qty) return { error: `Only ${await balance(b.id, loc)} in ${loc}` }
  const reference = clip(f.reference, 80)
  const rows = kind === "RETURN"
    ? [{ batchId: b.id, type: "RETURN", location: loc, delta: -qty, reference, createdBy: who(u) }, { batchId: b.id, type: "RETURN", location: CENTRAL, delta: qty, reference: loc, createdBy: who(u) }]
    : [{ batchId: b.id, type: kind, location: loc, delta: -qty, reference, reason: clip(f.reason, 200), createdBy: who(u) }]
  if (kind === "RETURN" && (await balance(b.id, loc)) < qty) return { error: `Only ${await balance(b.id, loc)} in ${loc}` }
  await prisma.invTxn.createMany({ data: rows })
  if (kind === "CONSUMPTION" && !b.openedAt) await prisma.invBatch.update({ where: { id: b.id }, data: { openedAt: new Date() } })
  await autoReorder(b.itemId)
  await writeAudit(prisma, { module: "INVENTORY", action: kind, entity: "InvBatch", entityId: b.id, actor: who(u), detail: `${b.lotNo} ${qty} @ ${loc} ${reference}` })
  refreshLab()
  return {}
}
export const consumeStock = async (f: F) => recordUsage(f, "CONSUMPTION")
export const wasteStock = async (f: F) => recordUsage(f, "WASTAGE")
export const returnStock = async (f: F) => recordUsage(f, "RETURN")

// ── Adjustments: technician requests, lab head approves ────────────────
export async function requestAdjustment(f: F): Promise<Result> {
  const u = await labActor()
  if (!u) return { error: DENIED }
  const delta = Math.trunc(num(f.delta)), reason = clip(f.reason, 300), location = clip(f.location, 60) || CENTRAL
  if (!f.batchId || !delta || !reason) return { error: "Batch, a non-zero change and a reason are required" }
  const a = await prisma.invAdjustment.create({ data: { batchId: String(f.batchId), location, delta, reason, requestedBy: who(u) } })
  await writeAudit(prisma, { module: "INVENTORY", action: "ADJUSTMENT_REQUESTED", entity: "InvAdjustment", entityId: a.id, actor: who(u), detail: `${delta} @ ${location}: ${reason}` })
  refreshLab()
  return { id: a.id }
}

export async function decideAdjustment(id: string, approve: boolean, note: string): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const a = await prisma.invAdjustment.findUnique({ where: { id } })
  if (!a || a.status !== "PENDING") return { error: "Already decided" }
  if (a.requestedBy === who(u)) return { error: "You cannot approve your own adjustment" }
  if (approve && a.delta < 0 && (await balance(a.batchId, a.location)) + a.delta < 0) return { error: "Stock would go negative" }
  await prisma.invAdjustment.update({ where: { id }, data: { status: approve ? "APPROVED" : "REJECTED", decidedBy: who(u), decisionNote: clip(note, 300), decidedAt: new Date() } })
  if (approve) await prisma.invTxn.create({ data: { batchId: a.batchId, type: "ADJUSTMENT", location: a.location, delta: a.delta, reason: a.reason, reference: id, createdBy: who(u), idempotencyKey: `adj:${id}` } })
  await writeAudit(prisma, { module: "INVENTORY", action: approve ? "ADJUSTMENT_APPROVED" : "ADJUSTMENT_REJECTED", entity: "InvAdjustment", entityId: id, actor: who(u), detail: `${a.delta} ${a.reason}` })
  refreshLab()
  return {}
}

// ── Storage monitoring ─────────────────────────────────────────────────
export async function logTemperature(f: F): Promise<Result> {
  const u = await labActor()
  if (!u) return { error: DENIED }
  const storage = clip(f.storage, 60), temp = num(f.temp)
  if (!storage || !Number.isFinite(temp)) return { error: "Storage name and temperature are required" }
  const min = Number.isFinite(num(f.min)) ? num(f.min) : null, max = Number.isFinite(num(f.max)) ? num(f.max) : null
  const deviation = (min != null && temp < min) || (max != null && temp > max)
  const t = await prisma.invTempLog.create({ data: { storage, temp, min, max, deviation, note: clip(f.note, 200), createdBy: who(u) } })
  if (deviation) await writeAudit(prisma, { module: "INVENTORY", action: "TEMP_DEVIATION", entity: "InvTempLog", entityId: t.id, actor: who(u), detail: `${storage} ${temp}°C (allowed ${min ?? "-"} to ${max ?? "-"})` })
  refreshLab()
  return { id: t.id }
}
