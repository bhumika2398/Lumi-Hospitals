"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { getLabUserOrNull } from "@/lib/lab/session"

type Result = { error?: string }
const DENIED = "Sign in to the laboratory first"
const clip = (s: unknown, n = 200) => String(s ?? "").trim().slice(0, n)
const done = (): Result => {
  revalidatePath("/lab", "layout")
  return {}
}
const event = (action: string, byName: string, detail?: string) => ({ events: { create: { action, byName, detail: detail || null } } })

/** Submit: unsigned results go to the lab head for approval; signed reports are released to the patient. */
export async function submitTests(ids: string[]): Promise<Result> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  // a received sample can go to the lab head without any values: the head then enters them
  const tests = await prisma.labTest.findMany({ where: { id: { in: ids.slice(0, 100) }, stage: { in: ["ACCESSIONED", "PARTIAL", "COMPLETED", "SIGNED"] } } })
  const now = new Date()
  let count = 0
  let blocked = false
  for (const t of tests) {
    if (t.stage !== "SIGNED" && t.submittedAt) continue
    if (t.stage !== "SIGNED" || !t.reportId) { blocked = true; continue }
    await prisma.labTest.update({ where: { id: t.id }, data: { stage: "DISPATCHED", dispatchedAt: now, submittedAt: now, ...event("Released to patient", user.name) } })
    count++
  }
  return count ? done() : { error: blocked ? "Sign the report first, then release it" : "Nothing to release." }
}

export async function setInstrument(testId: string, instrument: string): Promise<Result> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  const value = clip(instrument, 80)
  await prisma.labTest.update({ where: { id: testId }, data: { instrument: value || null, ...event("Instrument updated", user.name, value) } })
  return done()
}

/** Notify & assign: the name must belong to an active doctor or lab user. */
export async function assignTest(testId: string, name: string): Promise<Result> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  const value = clip(name, 120)
  if (value && !(await prisma.user.findFirst({ where: { name: value, active: true, role: { in: ["DOCTOR", "LAB_HEAD", "LAB_TECHNICIAN"] } } }))) return { error: "Choose a doctor from the list" }
  await prisma.labTest.update({ where: { id: testId }, data: { assignedTo: value || null, ...event(value ? "Assigned and notified" : "Assignment cleared", user.name, value) } })
  return done()
}

export async function releasePreliminary(testId: string): Promise<Result> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  const { count } = await prisma.labTest.updateMany({ where: { id: testId, reportId: { not: null }, stage: { in: ["ACCESSIONED", "PARTIAL", "COMPLETED"] } }, data: { preliminaryAt: new Date() } })
  if (!count) return { error: "Save results first. Signed reports are already final." }
  await prisma.labEvent.create({ data: { testId, action: "Preliminary report released", byName: user.name } })
  return done()
}

/** Run after saveResults: keeps the per-parameter descriptions and reopens the Submit step. */
export async function saveResultNotes(testId: string, notes: Record<string, string>): Promise<Result> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  if (!(await prisma.labTest.findUnique({ where: { id: testId }, select: { id: true } }))) return { error: "Test not found" }
  const clean = Object.fromEntries(Object.entries(notes).slice(0, 80).map(([k, v]) => [clip(k, 120), clip(v, 2000)]).filter(([, v]) => v))
  const old = await prisma.labRecord.findFirst({ where: { kind: "result-notes", data: { path: ["testId"], equals: testId } } })
  const data = { testId, notes: clean }
  if (old) await prisma.labRecord.update({ where: { id: old.id }, data: { data } })
  else if (Object.keys(clean).length) await prisma.labRecord.create({ data: { kind: "result-notes", data, createdBy: user.name } })
  // a technician's change has to be sent to the lab head again; the lab head's own edit keeps the flag set
  if (user.role !== "LAB_HEAD") await prisma.labTest.update({ where: { id: testId }, data: { submittedAt: null } })
  return done()
}

export async function updatePatientDetails(input: { patientId: string; orderId?: string; phone: string; email: string; address: string; history: string; referrer: string; organisation: string }): Promise<Result> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  const phone = clip(input.phone, 20)
  if (phone.replace(/\D/g, "").length < 10) return { error: "Enter a 10 digit phone number" }
  const email = clip(input.email, 120)
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return { error: "Enter a valid email" }
  await prisma.patient.update({ where: { id: input.patientId }, data: { phone, email: email || null, addressLine1: clip(input.address, 200) || null } })
  if (input.orderId) {
    await prisma.labOrder.updateMany({
      where: { id: input.orderId, patientId: input.patientId },
      data: { comment: clip(input.history, 500) || null, referrer: clip(input.referrer, 80) || "SELF", organisation: clip(input.organisation, 80) || "In-house Lab" },
    })
  }
  return done()
}
