"use server"

import { prisma } from "@/lib/prisma"
import { writeAudit } from "@/lib/lab/audit"
import { DEFAULT_RULES, DEFAULT_WARN, evaluateWestgard, sdiOf } from "@/lib/lab/qc"
import { autoVerify } from "@/lib/lab/automation"
import { clip, DENIED, HEAD_ONLY, labActor, num, refreshLab, type Result } from "@/lib/lab/guard"

type F = Record<string, unknown>

// ── QC materials, lots, targets, rules (lab head) ──────────────────────
export async function saveQcLot(f: F): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const material = clip(f.material, 100), lotNo = clip(f.lotNo, 60), expiry = new Date(String(f.expiry))
  if (!material || !lotNo || isNaN(expiry.getTime())) return { error: "Material, lot number and expiry are required" }
  const lot = await prisma.qcLot.create({ data: { material, lotNo, expiry, level: clip(f.level, 30) || "Level 1", manufacturer: clip(f.manufacturer, 80), storage: clip(f.storage, 60), stabilityDays: Math.max(0, num(f.stabilityDays) || 0), createdBy: u.name } })
  await writeAudit(prisma, { module: "QC", action: "QC_LOT_ADDED", entity: "QcLot", entityId: lot.id, actor: u.name, detail: `${material} ${lot.level} lot ${lotNo}` })
  refreshLab()
  return { id: lot.id }
}

export async function saveQcTarget(lotId: string, f: F): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const analyte = clip(f.analyte, 60), mean = num(f.mean), sd = num(f.sd)
  if (!analyte || !Number.isFinite(mean) || !(sd > 0)) return { error: "Analyte, mean and a standard deviation above zero are required" }
  const t = await prisma.qcTarget.create({ data: { lotId, analyte, instrument: clip(f.instrument, 60), unit: clip(f.unit, 20), mean, sd, source: clip(f.source, 80) } })
  await writeAudit(prisma, { module: "QC", action: "QC_TARGET_SET", entity: "QcTarget", entityId: t.id, actor: u.name, detail: `${analyte} mean ${mean} SD ${sd}` })
  refreshLab()
  return { id: t.id }
}

export async function saveQcConfig(f: F): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const analyte = clip(f.analyte, 60), instrument = clip(f.instrument, 60)
  if (!analyte) return { error: "Analyte is required" }
  const rules = String(f.rules ?? "").split(",").map((s) => s.trim()).filter(Boolean)
  const valid = new Set(["1-3s", "2-2s", "R-4s", "4-1s", "10x", "1-2s"])
  if (rules.some((r) => !valid.has(r))) return { error: "Rules must be from 1-3s, 2-2s, R-4s, 4-1s, 10x, 1-2s" }
  const data = { rules: rules.join(",") || DEFAULT_RULES.join(","), frequencyHours: Math.max(1, num(f.frequencyHours) || 24), holdOnFail: f.holdOnFail !== false && f.holdOnFail !== "no", updatedBy: u.name, updatedAt: new Date() }
  const c = await prisma.qcConfig.upsert({ where: { analyte_instrument: { analyte, instrument } }, create: { analyte, instrument, ...data }, update: data })
  await writeAudit(prisma, { module: "QC", action: "QC_RULES_CONFIGURED", entity: "QcConfig", entityId: c.id, actor: u.name, detail: `${analyte}/${instrument || "any"}: ${data.rules}, every ${data.frequencyHours}h, hold ${data.holdOnFail}` })
  refreshLab()
  return { id: c.id }
}

// ── Internal QC results: append-only; rules evaluated on save ──────────
export async function recordQcResult(f: F): Promise<Result> {
  const u = await labActor()
  if (!u) return { error: DENIED }
  const observed = num(f.observed)
  if (!f.targetId || !Number.isFinite(observed)) return { error: "Choose a control and enter the observed value" }
  const target = await prisma.qcTarget.findUnique({ where: { id: String(f.targetId) }, include: { lot: true } })
  if (!target) return { error: "Control target not found" }
  if (!target.lot.active || target.lot.expiry < new Date()) return { error: "This QC lot is expired or inactive" }
  const sdi = sdiOf(observed, target.mean, target.sd)
  const runLabel = clip(f.runLabel, 40) || new Date().toISOString().slice(0, 13)
  const cfg = await prisma.qcConfig.findFirst({ where: { analyte: target.analyte, instrument: { in: [target.instrument, ""] } }, orderBy: { instrument: "desc" } })
  const rules = (cfg?.rules ?? DEFAULT_RULES.join(",")).split(",").filter(Boolean)
  const prior = await prisma.qcResult.findMany({ where: { analyte: target.analyte, instrument: target.instrument }, orderBy: { createdAt: "desc" }, take: 12 })
  const superseded = new Set(prior.map((p) => p.supersedes).filter(Boolean))
  const series = [...prior.filter((p) => !superseded.has(p.id)).reverse().map((p) => ({ sdi: p.sdi, runLabel: p.runLabel })), { sdi, runLabel }]
  const { violations, warnings } = evaluateWestgard(series, rules, DEFAULT_WARN)
  const supersedes = f.supersedes ? String(f.supersedes) : null
  if (supersedes && !clip(f.comment)) return { error: "A correction needs a comment explaining why" }
  const r = await prisma.qcResult.create({ data: {
    lotId: target.lotId, analyte: target.analyte, instrument: target.instrument, targetMean: target.mean, targetSd: target.sd, unit: target.unit,
    observed, sdi, violations: violations.join(","), warnings: warnings.join(","), reagentBatchId: f.reagentBatchId ? String(f.reagentBatchId) : null,
    runLabel, operator: u.name, comment: clip(f.comment, 300), supersedes,
  } })
  if (violations.length && (cfg?.holdOnFail ?? true)) {
    await prisma.qcHold.create({ data: { analyte: target.analyte, instrument: target.instrument, resultId: r.id, reason: `QC failed: ${violations.join(", ")} (SDI ${sdi.toFixed(2)})` } })
  }
  await autoVerify({ reagentBatchId: r.reagentBatchId, analyte: target.analyte, instrument: target.instrument, lotId: target.lotId, observed, sdi, violations: r.violations, material: `${target.lot.material} ${target.lot.level}`, operator: u.name })
  await writeAudit(prisma, { module: "QC", action: supersedes ? "QC_RESULT_CORRECTED" : "QC_RESULT_RECORDED", entity: "QcResult", entityId: r.id, actor: u.name, detail: `${target.analyte} ${observed} SDI ${sdi.toFixed(2)} ${violations.length ? "VIOLATED " + violations.join(",") : "ok"}` })
  refreshLab()
  return { id: r.id }
}

/** Lab head reviews a result. The reviewer must differ from the operator. Override needs a reason. */
export async function reviewQcResult(resultId: string, decision: "ACCEPT" | "REJECT" | "OVERRIDE", reason: string): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const r = await prisma.qcResult.findUnique({ where: { id: resultId } })
  if (!r) return { error: "Result not found" }
  if (r.operator === u.name) return { error: "You cannot review a result you entered" }
  reason = clip(reason, 300)
  if (decision !== "ACCEPT" && !reason) return { error: "A reason is required" }
  if (decision === "ACCEPT" && r.violations) return { error: "A result that broke a rule cannot be accepted — reject it or record an override with a reason" }
  await prisma.qcReview.create({ data: { resultId, decision, reason, reviewer: u.name } })
  await writeAudit(prisma, { module: "QC", action: `QC_${decision}`, entity: "QcResult", entityId: resultId, actor: u.name, detail: `${r.analyte} ${reason}` })
  refreshLab()
  return {}
}

export async function releaseHold(holdId: string, f: F): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const h = await prisma.qcHold.findUnique({ where: { id: holdId } })
  if (!h || h.releasedAt) return { error: "Hold already released" }
  const reason = clip(f.reason, 300), investigation = clip(f.investigation, 400)
  if (!reason || !investigation) return { error: "Describe the investigation and the reason for release" }
  // release only if a later passing, accepted result exists for the analyte
  const since = (await prisma.qcResult.findUnique({ where: { id: h.resultId } }))!.createdAt
  const later = await prisma.qcResult.findMany({ where: { analyte: h.analyte, instrument: h.instrument, createdAt: { gt: since }, violations: "" }, select: { id: true } })
  const accepted = later.length ? await prisma.qcReview.findFirst({ where: { resultId: { in: later.map((r) => r.id) }, decision: { in: ["ACCEPT", "OVERRIDE"] } } }) : null
  if (!accepted) return { error: "Record a passing repeat QC result and have it accepted before releasing the hold" }
  await prisma.qcHold.update({ where: { id: holdId }, data: { releasedAt: new Date(), releasedBy: u.name, releaseReason: reason, investigation } })
  await writeAudit(prisma, { module: "QC", action: "HOLD_RELEASED", entity: "QcHold", entityId: holdId, actor: u.name, detail: `${h.analyte}: ${reason}` })
  refreshLab()
  return {}
}

// ── Reagent lot verification (linked to Inventory batches) ─────────────
export async function recordVerification(id: string, f: F): Promise<Result> {
  const u = await labActor()
  if (!u) return { error: DENIED }
  const v = await prisma.qcVerification.findUnique({ where: { id } })
  if (!v || v.status !== "PENDING") return { error: "This verification is not waiting for results" }
  const observation = clip(f.observation, 400)
  if (!observation) return { error: "Record what you observed (controls run on the new lot, and the outcome)" }
  await prisma.qcVerification.update({ where: { id }, data: { status: "RECORDED", observation, instrument: clip(f.instrument, 60), analyte: clip(f.analyte, 60) || v.analyte, lotId: f.lotId ? String(f.lotId) : null, recordedBy: u.name } })
  await writeAudit(prisma, { module: "QC", action: "VERIFICATION_RECORDED", entity: "QcVerification", entityId: id, actor: u.name, detail: observation })
  refreshLab()
  return {}
}

export async function decideVerification(id: string, accept: boolean, note: string): Promise<Result> {
  const u = await labActor(true)
  if (!u) return { error: HEAD_ONLY }
  const v = await prisma.qcVerification.findUnique({ where: { id }, include: { batch: true } })
  if (!v || v.status !== "RECORDED") return { error: "Results must be recorded before a decision" }
  if (v.recordedBy === u.name) return { error: "The person who recorded the verification cannot approve it" }
  note = clip(note, 300)
  if (!accept && !note) return { error: "A reason is required to reject" }
  if (accept) {
    // the linked controls must not have failed
    if (v.lotId) {
      const bad = await prisma.qcResult.findFirst({ where: { lotId: v.lotId, analyte: v.analyte, reagentBatchId: v.batchId, violations: { not: "" } } })
      if (bad) return { error: "A control run on this reagent lot broke a QC rule — it cannot be accepted" }
    }
  }
  await prisma.qcVerification.update({ where: { id }, data: { status: accept ? "ACCEPTED" : "REJECTED", decidedBy: u.name, decisionNote: note, decidedAt: new Date() } })
  await prisma.invBatch.update({ where: { id: v.batchId }, data: accept
    ? { status: "AVAILABLE", acceptedBy: u.name, acceptedAt: new Date() }
    : { status: "REJECTED", rejectReason: `QC verification rejected: ${note}`, acceptedBy: u.name, acceptedAt: new Date() } })
  if (!accept) {
    const left = (await prisma.invTxn.aggregate({ where: { batchId: v.batchId }, _sum: { delta: true } }))._sum.delta ?? 0
    if (left) await prisma.invTxn.create({ data: { batchId: v.batchId, type: "REVERSAL", location: "Central store", delta: -left, reason: note, createdBy: u.name } })
  }
  await writeAudit(prisma, { module: "QC", action: accept ? "VERIFICATION_ACCEPTED" : "VERIFICATION_REJECTED", entity: "QcVerification", entityId: id, actor: u.name, detail: `lot ${v.batch.lotNo} ${note}` })
  refreshLab()
  return {}
}
