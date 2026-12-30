"use server"

import { prisma } from "@/lib/prisma"
import { sampleTypeFor } from "@/lib/lab/workflow"
import { nextOrderNo, nextSampleId } from "@/lib/lab/queue"
import { clip, DENIED, HEAD_ONLY, labActor, refreshLab, type Result } from "@/lib/lab/guard"

const OPEN = ["BOOKED", "COLLECTED", "ACCESSIONED"]

/** Marks tests as sent to an outside (referral) laboratory. The sample is taken here, the testing is done there. */
export async function sendOut(testIds: string[], labName: string, refNo?: string): Promise<Result> {
  const user = await labActor()
  if (!user) return { error: DENIED }
  const lab = clip(labName, 80)
  if (!lab) return { error: "Enter the name of the referral lab" }
  const tests = await prisma.labTest.findMany({ where: { id: { in: testIds.slice(0, 100) }, stage: { in: OPEN }, outsourcedTo: null } })
  if (!tests.length) return { error: "Pick at least one test that has not been sent out" }
  const now = new Date()
  for (const t of tests) {
    await prisma.labTest.update({
      where: { id: t.id },
      data: {
        outsourced: true,
        outsourcedTo: lab,
        ...(t.stage === "BOOKED" ? { stage: "COLLECTED", collectedAt: now } : {}),
        events: { create: { action: "Sent to referral lab", detail: `${lab}${clip(refNo, 40) ? ` · ref ${clip(refNo, 40)}` : ""}`, byName: user.name } },
      },
    })
  }
  refreshLab()
  return {}
}

/** The referral lab's report has arrived: the test goes to the lab head to enter the values, review, sign and release. */
export async function receiveReport(testIds: string[], note?: string): Promise<Result> {
  const user = await labActor()
  if (!user) return { error: DENIED }
  const tests = await prisma.labTest.findMany({ where: { id: { in: testIds.slice(0, 100) }, outsourced: true, stage: { in: OPEN } } })
  if (!tests.length) return { error: "Nothing sent out is waiting for a report" }
  const now = new Date()
  for (const t of tests) {
    await prisma.labTest.update({
      where: { id: t.id },
      data: {
        stage: "ACCESSIONED",
        collectedAt: t.collectedAt ?? now,
        receivedAt: t.receivedAt ?? now,
        events: { create: { action: "Report received from referral lab", detail: `${t.outsourcedTo ?? ""}${clip(note, 100) ? ` · ${clip(note, 100)}` : ""}`.trim() || null, byName: user.name } },
      },
    })
  }
  refreshLab()
  return {}
}

export interface OutsideInput {
  patientId: string
  labName: string
  labRef?: string
  /** India time, "YYYY-MM-DDTHH:mm": when the outside lab took the sample */
  collectedAt?: string
  /** ids of the outsourced tests (the outsourced price list) found in the outside report */
  testIds: string[]
}

/**
 * A patient was tested at another lab. Their report is received here: it is entered under the patient's Lumi record,
 * goes straight to the lab head for review, signature and release. Nothing is billed because Lumi did not run the test.
 */
export async function receiveOutsideReport(input: OutsideInput): Promise<Result & { testIds?: string[] }> {
  const user = await labActor()
  if (!user) return { error: DENIED }
  const lab = clip(input.labName, 80)
  if (!lab) return { error: "Enter the name of the lab that did the test" }
  const listed = await prisma.rateItem.findMany({ where: { category: "OUTSOURCED", active: true, id: { in: [...new Set(input.testIds)].slice(0, 40) } }, orderBy: { name: "asc" } })
  if (!listed.length) return { error: "Pick at least one test" }
  const patient = await prisma.patient.findUnique({ where: { id: input.patientId }, select: { id: true } })
  if (!patient) return { error: "Choose the patient. Register them first if they are new" }
  const taken = input.collectedAt && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.collectedAt) ? new Date(`${input.collectedAt}:00+05:30`) : null
  const now = new Date()
  const collectedAt = taken && !Number.isNaN(taken.getTime()) && taken <= now ? taken : now
  const ref = clip(input.labRef, 40)

  const testIds = await prisma.$transaction(async (tx) => {
    const sampleIds = new Map<string, string>()
    const tests = []
    for (const p of listed) {
      const sampleType = sampleTypeFor(undefined)
      if (!sampleIds.has(sampleType)) sampleIds.set(sampleType, await nextSampleId(tx))
      tests.push({
        panelKey: "custom",
        name: p.name,
        department: "OUTSOURCED",
        sampleType,
        sampleId: sampleIds.get(sampleType)!,
        price: 0,
        stage: "ACCESSIONED",
        outsourced: true,
        outsourcedTo: lab,
        collectedAt,
        receivedAt: now,
        events: { create: { action: "Report received from outside lab", detail: `${lab}${ref ? ` · ref ${ref}` : ""} · patient was tested at their lab`, byName: user.name } },
      })
    }
    const order = await tx.labOrder.create({
      data: {
        orderNo: await nextOrderNo(tx),
        patientId: patient.id,
        referrer: `Outside lab: ${lab}`.slice(0, 80),
        organisation: lab,
        collectionType: "OUTSIDE",
        sampleCollectAt: collectedAt,
        comment: ref ? `Outside lab report no. ${ref}` : null,
        createdByName: user.name,
        tests: { create: tests },
      },
      include: { tests: { select: { id: true } } },
    })
    return order.tests.map((t) => t.id)
  })
  refreshLab()
  return { testIds }
}

// ── The outsourced price list (lab head only) ───────────────────────────────

/** Adds a test to the outsourced list, or changes the price of one already there. */
export async function saveOutsourcedTest(name: string, price: number): Promise<Result> {
  if (!(await labActor(true))) return { error: HEAD_ONLY }
  const n = clip(name, 80)
  if (!n) return { error: "Enter the test name" }
  if (!Number.isFinite(price) || price < 0 || price > 1_000_000) return { error: "Enter a valid price" }
  const found = await prisma.rateItem.findFirst({ where: { category: "OUTSOURCED", name: { equals: n, mode: "insensitive" } } })
  if (found) await prisma.rateItem.update({ where: { id: found.id }, data: { price, active: true } })
  else await prisma.rateItem.create({ data: { category: "OUTSOURCED", name: n, group: "OUTSOURCED", price } })
  refreshLab()
  return {}
}

/** Takes a test off the outsourced list (it stays on past bills and reports). */
export async function removeOutsourcedTest(id: string): Promise<Result> {
  if (!(await labActor(true))) return { error: HEAD_ONLY }
  await prisma.rateItem.updateMany({ where: { id, category: "OUTSOURCED" }, data: { active: false } })
  refreshLab()
  return {}
}
