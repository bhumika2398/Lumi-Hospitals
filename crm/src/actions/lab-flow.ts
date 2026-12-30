"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { verifyPassword } from "@/lib/auth"
import { getLabUserOrNull } from "@/lib/lab/session"
import { logAudit } from "@/lib/audit"
import { generateBillNumber, generateLabNumber, generateReceiptNumber } from "@/lib/sequence"
import { calculateAge } from "@/lib/format"
import { defaultGroup, differentialError, flagFor, panelByKey, refFor, GROUP_LABEL, type SampleGroup } from "@/lib/lab/templates"
import { criticalFor } from "@/lib/lab/critical"
import { isLabHead, sampleTypeFor, SIGNED_WITH_PASSKEY } from "@/lib/lab/workflow"
import { nextOrderNo, nextSampleId } from "@/lib/lab/queue"
import { IN_HOUSE, ORGANISATIONS, PATIENT_TYPES } from "@/components/lab/registration/shared"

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
  /** where the sample is when the bill is confirmed */
  sampleStatus?: "WAITING" | "COLLECTED" | "RECEIVED"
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
const OUT_SUFFIX = " (Outsourced)"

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
    // the sample is taken at the counter; the test waits in Accession until it is received, then goes to Pending Reports
    const received = new Date()
    const status = input.sampleStatus === "WAITING" || input.sampleStatus === "RECEIVED" ? input.sampleStatus : "COLLECTED"
    // tests on the outsourced price list are tested by an outside lab
    const outsourcedNames = new Set((await tx.rateItem.findMany({ where: { category: "OUTSOURCED", name: { in: items.map((i) => i.name.replace(OUT_SUFFIX, "")) } }, select: { name: true } })).map((r) => r.name))
    const sampleIds = new Map<string, string>()
    const tests = []
    for (const i of items) {
      const panel = panelByKey(i.panelKey)
      const sampleType = sampleTypeFor(panel)
      if (!sampleIds.has(sampleType)) sampleIds.set(sampleType, await nextSampleId(tx))
      tests.push({
        panelKey: panel ? panel.key : "custom",
        name: !panel && outsourcedNames.has(i.name.replace(OUT_SUFFIX, "")) && i.name.endsWith(OUT_SUFFIX) ? i.name.replace(OUT_SUFFIX, "") : i.name,
        department: panel?.department ?? "OTHER",
        sampleType,
        sampleId: sampleIds.get(sampleType)!,
        price: i.price - i.concession,
        outsourced: !panel && i.name.endsWith(OUT_SUFFIX) && outsourcedNames.has(i.name.replace(OUT_SUFFIX, "")),
        stage: status === "WAITING" ? "BOOKED" : status === "RECEIVED" ? "ACCESSIONED" : "COLLECTED",
        ...(status !== "WAITING" ? { collectedAt: received } : {}),
        ...(status === "RECEIVED" ? { receivedAt: received } : {}),
        events: { create: [{ action: "Billed", byName: user.name }, ...(status !== "WAITING" ? [{ action: "Sample collected", byName: user.name }] : []), ...(status === "RECEIVED" ? [{ action: "Sample received", byName: user.name }] : [])] },
      })
    }
    const order = await tx.labOrder.create({
      data: {
        orderNo: await nextOrderNo(tx),
        patientId: patient.id,
        billId: bill.id,
        designation: clip(input.designation, 10) || null,
        patientType,
        organisation: ORGANISATIONS.includes(String(input.organisation)) ? String(input.organisation) : IN_HOUSE,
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
  // the technician and the lab head can both receive samples and release a signed report
  const headOnly = false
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
    // a hand-marked critical (e.g. a positive culture) gets its own alert to call out, like the automatic ones
    if (action === "critical") {
      if (!t.critical) await prisma.criticalAlert.upsert({ where: { testId_analyte: { testId: t.id, analyte: "Marked critical" } }, create: { testId: t.id, analyte: "Marked critical", value: "-", limitText: "Marked critical by the lab (microbiology alert value)", department: t.department }, update: {} })
      else await prisma.criticalAlert.deleteMany({ where: { testId: t.id, analyte: "Marked critical", calledAt: null } })
    }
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

/** The three times printed on the report. Typed as IST "YYYY-MM-DDTHH:mm"; blank leaves a time unchanged. */
export async function saveTimes(testId: string, times: { collectedAt: string; receivedAt: string; completedAt: string }): Promise<Result> {
  const user = await labUser()
  if (!user) return { error: DENIED }
  const read = (v: string) => (v ? new Date(`${v}:00+05:30`) : undefined)
  const [collectedAt, receivedAt, completedAt] = [read(times.collectedAt), read(times.receivedAt), read(times.completedAt)]
  for (const d of [collectedAt, receivedAt, completedAt]) if (d && Number.isNaN(d.getTime())) return { error: "Enter valid dates and times" }
  if (collectedAt && receivedAt && receivedAt < collectedAt) return { error: "Receiving time cannot be before collection time" }
  if (receivedAt && completedAt && completedAt < receivedAt) return { error: "Reporting time cannot be before receiving time" }
  const test = await prisma.labTest.findUnique({ where: { id: testId }, select: { id: true } })
  if (!test) return { error: "Test not found" }
  await prisma.labTest.update({
    where: { id: testId },
    data: { ...(collectedAt && { collectedAt }), ...(receivedAt && { receivedAt }), ...(completedAt && { completedAt }), events: { create: { action: "Report times edited", byName: user.name } } },
  })
  refresh()
  return {}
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
  const ageDaysOnTest = patient.dob ? Math.max(0, Math.floor(((test.receivedAt ?? test.createdAt).getTime() - patient.dob.getTime()) / 86_400_000)) : null
  const items = input.rows.slice(0, 80).flatMap((r) => {
    const testName = clip(r.testName, 120)
    const value = clip(r.value, 500)
    if (!testName || !value) return []
    // hospital formats carry their own ranges; only free rows take the typed one
    const row = panel?.rows.find((x) => x.name === testName)
    const ref = row ? refFor(row, group, { ageDays: patient.dob ? Math.floor((Date.now() - patient.dob.getTime()) / 86_400_000) : null, sex: patient.gender }) : clip(r.referenceRange, 80)
    const unit = row ? (row.unit ?? null) : clip(r.unit, 30) || null
    // the hospital's critical limits override the ordinary high / low flag
    const critical = criticalFor(test.panelKey, testName, value, ageDaysOnTest)
    const flag = critical ? ("CRITICAL" as const) : flagFor(value, ref)
    return [{ testName, value, unit, referenceRange: ref || null, flag, highlight: !!r.highlight }]
  })
  const hits = items.flatMap((i) => {
    const hit = criticalFor(test.panelKey, i.testName, i.value, ageDaysOnTest)
    return hit ? [{ ...hit, value: i.value, unit: i.unit ?? hit.unit }] : []
  })
  const findings = clip(input.findings, 5000) || null
  const diffError = differentialError(test.panelKey, Object.fromEntries(items.map((i) => [i.testName, i.value])))
  if (diffError) return { error: diffError }
  if (!items.length && !findings) return { error: "Enter at least one result" }
  const complete = !panel?.rows.length || panel.rows.every((r) => r.name === "Other" || r.name === "Others" || items.some((i) => i.testName === r.name))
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
        ...(hits.length ? { critical: true } : {}),
        // a technician's save must be sent to the lab head again; the head's own entry is already with the head
        submittedAt: isLabHead(user.role) ? now : null,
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
    // critical values: one alert per analyte, to be phoned through and logged. A call already logged is kept.
    await tx.criticalAlert.deleteMany({ where: { testId: test.id, calledAt: null, NOT: { analyte: { in: [...hits.map((h) => h.analyte), "Marked critical"] } } } })
    for (const h of hits) {
      await tx.criticalAlert.upsert({
        where: { testId_analyte: { testId: test.id, analyte: h.analyte } },
        create: { testId: test.id, analyte: h.analyte, value: h.value, unit: h.unit || null, limitText: h.limitText, department: h.department },
        update: { value: h.value, unit: h.unit || null, limitText: h.limitText },
      })
    }
    if (hits.length) await tx.labEvent.create({ data: { testId: test.id, action: "Critical value", detail: hits.map((h) => `${h.analyte} ${h.value} ${h.unit ?? ""} (critical: ${h.limitText})`.replace(/\s+/g, " ")).join("; "), byName: user.name } })
  })
  refresh()
  return {}
}

/**
 * Review and sign. The passkey is the signing doctor's password: a technician can sign too, once the doctor has given the passkey.
 * The signature is always recorded as the doctor's.
 */
export async function signTests(testIds: string[], passkey: string, doctorId?: string): Promise<Result> {
  // the technician and the lab head both review and sign; the doctor's passkey is what authorises it
  const user = await labUser()
  if (!user) return { error: DENIED }
  const doctor = await prisma.user.findFirst({ where: { id: doctorId || (isLabHead(user.role) ? user.id : "none"), role: "LAB_HEAD", active: true } })
  if (!doctor) return { error: "Select the signing doctor" }
  if (!verifyPassword(String(passkey).trim(), doctor.passwordHash)) return { error: "Wrong passkey" }
  const tests = await prisma.labTest.findMany({ where: { id: { in: testIds.slice(0, 100) }, stage: { in: ["COMPLETED", "PARTIAL"] }, reportId: { not: null } } })
  if (!tests.length) return { error: "Nothing to sign. Enter and save the values first" }
  for (const t of tests) {
    await prisma.labTest.update({
      where: { id: t.id },
      data: { stage: "SIGNED", signedAt: new Date(), signedById: doctor.id, signedByName: doctor.name, events: { create: { action: SIGNED_WITH_PASSKEY, byName: doctor.name, detail: doctor.id === user.id ? null : `Verified by ${user.name} (technician) with ${doctor.name}'s passkey` } } },
    })
  }
  refresh()
  return {}
}
