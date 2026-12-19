"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { verifyPassword } from "@/lib/auth"
import { getLabUserOrNull } from "@/lib/lab/session"
import { logAudit } from "@/lib/audit"
import { generateBillNumber, generateLabNumber, generateReceiptNumber } from "@/lib/sequence"
import { calculateAge } from "@/lib/format"
import { defaultGroup, flagFor, panelByKey, refFor, GROUP_LABEL, type SampleGroup } from "@/lib/lab/templates"
import { isLabHead, sampleTypeFor, SIGNED_WITH_PASSKEY } from "@/lib/lab/workflow"
import { nextOrderNo, nextSampleId } from "@/lib/lab/queue"
import { IN_HOUSE, PATIENT_TYPES } from "@/components/lab/registration/shared"

type Result = { error?: string; id?: string }

async function labUser(headOnly = false) {
  const user = await getLabUserOrNull()
  if (!user) return null
  if (headOnly && !isLabHead(user.role)) return null
  return user
}
const DENIED = "Your account cannot do this"
const HEAD_ONLY = "Only the lab head can do this"
const clip = (s: unknown, n = 200) => String(s ?? "").trim().slice(0, n)
const refresh = () => revalidatePath("/lab", "layout")

export interface OrderInput {
  patientId: string
  designation?: string
  patientType: string
  organisation?: string
  referrer?: string
  consultingDoctor?: string
  emergency?: boolean
  sampleCollectAt?: string
  comment?: string
  items: { panelKey: string; name: string; price: number; concession: number }[]
  paid: number
  method: "CASH" | "CARD" | "UPI" | "NET_BANKING" | "INSURANCE"
  /** card type or transaction number */
  paymentRef?: string
  /** bill-level concession, on top of the per-test ones */
  concession?: number
  additionalAmount?: number
  /** India time, "YYYY-MM-DDTHH:mm" */
  billTime?: string
  collectionType?: string
  mrn?: string
  nationalId?: string
  phoneBelongsTo?: string
  whatsapp?: boolean
  medicalHistory?: Record<string, string>
}

const money = (n: unknown) => Math.round(Math.max(0, Number(n) || 0) * 100) / 100
/** datetime-local values are India time, whatever the server's zone is. */
function istTime(s?: string) {
  if (!s || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null
  const d = new Date(`${s}:00+05:30`)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Bill a patient for tests: creates the invoice (seen in Billing), the payment and one sample per sample type. */
export async function createLabOrder(input: OrderInput): Promise<Result & { billId?: string; testIds?: string[] }> {
  const user = await labUser()
  if (!user) return { error: DENIED }
  const items = input.items.slice(0, 40).map((i) => {
    const price = Math.max(0, Number(i.price) || 0)
    return { panelKey: clip(i.panelKey, 40), name: clip(i.name, 120), price, concession: Math.min(price, Math.max(0, Number(i.concession) || 0)) }
  })
  if (!items.length || items.some((i) => !i.name)) return { error: "Add at least one test" }
  const total = items.reduce((s, i) => s + i.price, 0)
  // spread the bill-level concession over the tests, so test prices always add up to what was charged
  const before = money(total - items.reduce((s, i) => s + i.concession, 0))
  const extra = Math.min(before, money(input.concession))
  let left = extra
  items.forEach((i, n) => {
    const share = n === items.length - 1 ? left : Math.min(left, money((extra * (i.price - i.concession)) / (before || 1)))
    i.concession = money(i.concession + share)
    left = money(left - share)
  })
  const discount = money(items.reduce((s, i) => s + i.concession, 0))
  const additional = money(input.additionalAmount)
  const net = money(total - discount + additional)
  const paid = money(input.paid)
  const billTime = istTime(input.billTime)
  if (billTime && billTime.getTime() > Date.now() + 5 * 60_000) return { error: "Bill booking time cannot be in the future" }
  if (paid > net + 0.01) return { error: "Paid amount is more than the bill" }
  const patient = await prisma.patient.findUnique({ where: { id: input.patientId }, select: { id: true } })
  if (!patient) return { error: "Choose a patient" }
  const patientType = PATIENT_TYPES.includes(input.patientType) ? input.patientType : "OPD"

  const created = await prisma.$transaction(async (tx) => {
    const bill = await tx.bill.create({
      data: {
        billNumber: await generateBillNumber(tx),
        patientId: patient.id,
        totalAmount: money(total + additional),
        ...(billTime ? { issuedAt: billTime } : {}),
        discountAmount: discount,
        netAmount: net,
        amountPaid: paid,
        balanceDue: money(net - paid),
        status: paid >= net ? "PAID" : paid > 0 ? "PARTIALLY_PAID" : "PENDING",
        items: { create: [...items.map((i) => ({ description: i.name, unitPrice: i.price, amount: i.price })), ...(additional ? [{ description: "Additional charges", unitPrice: additional, amount: additional }] : [])] },
      },
    })
    if (paid > 0) {
      // cash goes into the open cash counter, as it does for other bills
      const cashSession = input.method === "CASH" ? await tx.cashSession.findFirst({ where: { status: "OPEN" }, orderBy: { openedAt: "desc" } }) : null
      await tx.payment.create({
        data: { receiptNumber: await generateReceiptNumber(tx), patientId: patient.id, billId: bill.id, amount: paid, method: input.method, referenceNumber: clip(input.paymentRef, 40) || null, receivedById: user.id, cashSessionId: cashSession?.id ?? null },
      })
    }
    const sampleIds = new Map<string, string>()
    const tests = []
    for (const i of items) {
      const panel = panelByKey(i.panelKey)
      const sampleType = sampleTypeFor(panel)
      if (!sampleIds.has(sampleType)) sampleIds.set(sampleType, await nextSampleId(tx))
      tests.push({
        panelKey: panel ? panel.key : "custom",
        name: i.name,
        department: panel?.department ?? "OTHER",
        sampleType,
        sampleId: sampleIds.get(sampleType)!,
        price: i.price - i.concession,
        events: { create: { action: "Billed", byName: user.name } },
      })
    }
    const order = await tx.labOrder.create({
      data: {
        orderNo: await nextOrderNo(tx),
        patientId: patient.id,
        billId: bill.id,
        designation: clip(input.designation, 10) || null,
        patientType,
        organisation: IN_HOUSE,
        referrer: clip(input.referrer, 80) || "SELF",
        consultingDoctor: clip(input.consultingDoctor, 80) || null,
        emergency: !!input.emergency,
        sampleCollectAt: istTime(input.sampleCollectAt),
        ...(billTime ? { createdAt: billTime } : {}),
        collectionType: ["HOME", "B2B", "APPOINTMENT"].includes(input.collectionType ?? "") ? input.collectionType! : "WALKIN",
        mrn: clip(input.mrn, 60) || null,
        nationalId: clip(input.nationalId, 60) || null,
        phoneBelongsTo: input.phoneBelongsTo === "RELATIVE" ? "RELATIVE" : "PATIENT",
        whatsapp: input.whatsapp !== false,
        medicalHistory: Object.fromEntries(Object.entries(input.medicalHistory ?? {}).slice(0, 20).map(([k, v]) => [clip(k, 40), clip(v, 300)])),
        additionalAmount: additional,
        comment: clip(input.comment, 500) || null,
        createdByName: user.name,
        tests: { create: tests },
      },
      include: { tests: { select: { id: true } } },
    })
    return { orderId: order.id, billId: bill.id, testIds: order.tests.map((t) => t.id) }
  })
  await logAudit({ action: "BILL_CREATED", entityType: "Bill", entityId: created.billId, metadata: { source: "laboratory" }, userId: user.id, userName: user.name, userRole: user.role })
  refresh()
  return { id: created.orderId, billId: created.billId, testIds: created.testIds }
}

export type SampleAction = "collect" | "receive" | "reject" | "recollect" | "cancel" | "rerun" | "outsource" | "critical" | "dispatch" | "printed"

export async function sampleAction(testIds: string[], action: SampleAction, reason?: string): Promise<Result> {
  // accession (receive / reject) belongs to the lab head
  const headOnly = action === "receive" || action === "reject"
  const user = await labUser(headOnly)
  if (!user) return { error: headOnly ? HEAD_ONLY : DENIED }
  const tests = await prisma.labTest.findMany({ where: { id: { in: testIds.slice(0, 100) } } })
  const now = new Date()
  const note = clip(reason)
  let done = 0
  for (const t of tests) {
    const data: Record<string, unknown> | null =
      action === "collect" && t.stage === "BOOKED" ? { stage: "COLLECTED", collectedAt: now }
      : action === "receive" && (t.stage === "COLLECTED" || t.stage === "BOOKED") ? { stage: "ACCESSIONED", collectedAt: t.collectedAt ?? now, receivedAt: now }
      : action === "reject" && ["COLLECTED", "ACCESSIONED"].includes(t.stage) ? { stage: "REJECTED", rejectReason: note || "Not stated", receivedAt: null }
      : action === "recollect" && t.stage === "REJECTED" ? { stage: "BOOKED", collectedAt: null }
      : action === "cancel" && !["SIGNED", "DISPATCHED"].includes(t.stage) ? { stage: "CANCELLED", rejectReason: note || null }
      : action === "rerun" && ["PARTIAL", "COMPLETED"].includes(t.stage) ? { rerun: "REQUESTED", stage: "ACCESSIONED", completedAt: null }
      : action === "outsource" ? { outsourced: !t.outsourced }
      : action === "critical" ? { critical: !t.critical }
      : action === "dispatch" && t.stage === "SIGNED" ? { stage: "DISPATCHED", dispatchedAt: now }
      : action === "printed" && ["SIGNED", "DISPATCHED"].includes(t.stage) ? { printedAt: now }
      : null
    if (!data) continue
    // a rejected sample's values must not survive into the recollected one
    if (action === "reject" && t.reportId) await prisma.clinicalReport.delete({ where: { id: t.reportId } })
    await prisma.labTest.update({ where: { id: t.id }, data: { ...data, events: { create: { action, detail: note || null, byName: user.name } } } })
    done++
  }
  if (!done) return { error: action === "dispatch" || action === "printed" ? "The lab head has to sign the report first" : "Nothing to update at this stage" }
  refresh()
  return {}
}

export interface ResultInput {
  testId: string
  group: SampleGroup
  rows: { testName: string; value: string; unit: string; referenceRange: string; highlight: boolean }[]
  findings?: string
  impression?: string
  /** why a signed report is being changed */
  reason?: string
}

export async function saveResults(input: ResultInput): Promise<Result> {
  const user = await labUser()
  if (!user) return { error: DENIED }
  const test = await prisma.labTest.findUnique({ where: { id: input.testId }, include: { order: { include: { patient: true } }, report: { include: { labResults: true } } } })
  if (!test) return { error: "Test not found" }
  if (!["ACCESSIONED", "PARTIAL", "COMPLETED", "SIGNED", "DISPATCHED"].includes(test.stage)) return { error: "Receive the sample (accession) before entering results" }

  const panel = panelByKey(test.panelKey)
  const patient = test.order.patient
  const group = input.group in GROUP_LABEL ? input.group : defaultGroup(patient.gender, calculateAge(patient.dob), patient.dob)
  const items = input.rows.slice(0, 80).flatMap((r) => {
    const testName = clip(r.testName, 120)
    const value = clip(r.value, 500)
    if (!testName || !value) return []
    // hospital formats carry their own ranges; only free rows take the typed one
    const row = panel?.rows.find((x) => x.name === testName)
    const ref = row ? refFor(row, group) : clip(r.referenceRange, 80)
    const unit = row ? (row.unit ?? null) : clip(r.unit, 30) || null
    const flag = flagFor(value, ref)
    return [{ testName, value, unit, referenceRange: ref || null, flag, highlight: !!r.highlight }]
  })
  const findings = clip(input.findings, 5000) || null
  if (!items.length && !findings) return { error: "Enter at least one result" }
  const complete = !panel?.rows.length || panel.rows.every((r) => r.name === "Other" || items.some((i) => i.testName === r.name))
  const now = new Date()
  const wasSigned = test.stage === "SIGNED" || test.stage === "DISPATCHED"

  // once a report has been signed, every later change is kept as an amendment
  const earlier = await prisma.labRecord.count({ where: { kind: "amendment", data: { path: ["testId"], equals: test.id } } })
  const old = new Map(test.report?.labResults.map((r) => [r.testName, r.value]))
  const next = new Map(items.map((i) => [i.testName, i.value]))
  const changes = [...new Set([...old.keys(), ...next.keys()])].flatMap((name) => ((old.get(name) ?? "") === (next.get(name) ?? "") ? [] : [{ name, from: old.get(name) ?? "", to: next.get(name) ?? "" }]))
  if ((test.report?.findings ?? null) !== findings) changes.push({ name: "Report text", from: clip(test.report?.findings, 300), to: clip(findings, 300) })
  const amending = wasSigned || (earlier > 0 && changes.length > 0)
  const reason = clip(input.reason, 300)
  if (amending && !reason) return { error: "Enter the reason for amending this report" }

  await prisma.$transaction(async (tx) => {
    if (amending) await tx.labRecord.create({ data: { kind: "amendment", createdBy: user.name, data: { testId: test.id, reason, changes } } })
    const data = { sampleGroup: group, findings, impression: clip(input.impression, 1000) || null, status: "COMPLETED" as const }
    let reportId = test.reportId
    if (reportId) {
      await tx.labResultItem.deleteMany({ where: { reportId } })
      await tx.clinicalReport.update({ where: { id: reportId }, data: { ...data, labResults: { create: items } } })
    } else {
      const report = await tx.clinicalReport.create({
        data: { ...data, patientId: patient.id, type: "LAB", title: test.name, modality: test.panelKey, labNo: await generateLabNumber(tx), labResults: { create: items } },
      })
      reportId = report.id
    }
    await tx.labTest.update({
      where: { id: test.id },
      data: {
        reportId,
        stage: complete ? "COMPLETED" : "PARTIAL",
        completedAt: complete ? now : null,
        reportedBy: user.name,
        rerun: test.rerun === "REQUESTED" ? "DONE" : test.rerun,
        // any change after signing needs a fresh signature
        signedAt: null,
        signedById: null,
        signedByName: null,
        dispatchedAt: null,
        printedAt: null,
        events: { create: { action: wasSigned ? "Amended after signing (signature removed)" : "Results saved", detail: amending ? reason : null, byName: user.name } },
      },
    })
  })
  refresh()
  return {}
}

/**
 * Review and sign. The passkey is the signing lab head's password, so a technician's session can
 * only sign when that doctor types it in. The signature is recorded as the doctor's.
 */
export async function signTests(testIds: string[], passkey: string, doctorId?: string): Promise<Result> {
  const user = await labUser()
  if (!user) return { error: DENIED }
  const signerId = doctorId || (isLabHead(user.role) ? user.id : "")
  const doctor = signerId ? await prisma.user.findFirst({ where: { id: signerId, role: "LAB_HEAD", active: true } }) : null
  if (!doctor) return { error: "Select Signing Doctor" }
  if (!verifyPassword(String(passkey), doctor.passwordHash)) return { error: "Wrong passkey" }
  const tests = await prisma.labTest.findMany({ where: { id: { in: testIds.slice(0, 100) }, stage: { in: ["COMPLETED", "PARTIAL"] }, reportId: { not: null } } })
  if (!tests.length) return { error: "Nothing is waiting for a signature" }
  for (const t of tests) {
    await prisma.labTest.update({
      where: { id: t.id },
      data: { stage: "SIGNED", signedAt: new Date(), signedById: doctor.id, signedByName: doctor.name, events: { create: { action: SIGNED_WITH_PASSKEY, byName: doctor.name, detail: doctor.id === user.id ? null : `Passkey entered on ${user.name}'s session` } } },
    })
  }
  refresh()
  return {}
}
