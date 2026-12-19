"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { getLabUserOrNull } from "@/lib/lab/session"
import { calculateAge, patientDisplayName } from "@/lib/format"

type Result = { error?: string }
const DENIED = "Sign in to the laboratory first"
const clip = (s: unknown, n = 200) => String(s ?? "").trim().slice(0, n)
const ids = (v: string[]) => (Array.isArray(v) ? v.map(String).slice(0, 200) : [])
const refresh = () => revalidatePath("/lab", "layout")

/** Assign tests to the signed-in user, or release them. */
export async function assignTests(testIds: string[], toMe: boolean): Promise<Result> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  const tests = await prisma.labTest.findMany({ where: { id: { in: ids(testIds) }, stage: { notIn: ["CANCELLED", "DISPATCHED"] } }, select: { id: true } })
  if (!tests.length) return { error: "Select tests that are still open" }
  for (const t of tests) {
    await prisma.labTest.update({
      where: { id: t.id },
      data: { assignedTo: toMe ? user.name : null, events: { create: { action: toMe ? "Assigned" : "Unassigned", detail: user.name, byName: user.name } } },
    })
  }
  refresh()
  return {}
}

export async function setInstrument(testIds: string[], instrument: string): Promise<Result> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  const name = clip(instrument, 80)
  const tests = await prisma.labTest.findMany({ where: { id: { in: ids(testIds) } }, select: { id: true } })
  if (!tests.length) return { error: "Select at least one test" }
  for (const t of tests) {
    await prisma.labTest.update({ where: { id: t.id }, data: { instrument: name || null, events: { create: { action: "Instrument set", detail: name || "Removed", byName: user.name } } } })
  }
  refresh()
  return {}
}

export interface FoundSample {
  ids: string[]
  sampleId: string
  uhid: string
  name: string
  ageSex: string
  tests: string
}

/** Scan mode: whose tube this is, and what is in it. */
export async function findSample(sampleId: string): Promise<{ error?: string; found?: FoundSample }> {
  if (!(await getLabUserOrNull())) return { error: DENIED }
  const code = clip(sampleId, 30)
  if (!code) return { error: "Scan or type a sample ID" }
  const tests = await prisma.labTest.findMany({ where: { sampleId: code }, include: { order: { include: { patient: true } } } })
  if (!tests.length) return { error: `No sample ${code}` }
  const p = tests[0].order.patient
  const age = calculateAge(p.dob)
  return {
    found: {
      ids: tests.map((t) => t.id),
      sampleId: code,
      uhid: p.uhid,
      name: patientDisplayName(p),
      ageSex: `${p.gender?.[0] ?? "-"}/${age === null ? "-" : `${age} years`}`,
      tests: tests.map((t) => t.name).join(", "),
    },
  }
}

export interface CalloutInput {
  testId: string
  informedTo: string
  role: string
  phone: string
  at: string
  readBack: boolean
  notes: string
}

/** Record that a critical value was phoned through. */
export async function logCallout(input: CalloutInput): Promise<Result> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  const informedTo = clip(input.informedTo, 80)
  if (!informedTo) return { error: "Enter who was informed" }
  // the form sends India time without a zone
  const at = input.at ? new Date(`${clip(input.at, 16)}:00+05:30`) : new Date()
  if (Number.isNaN(at.getTime()) || at.getTime() > Date.now() + 5 * 60_000) return { error: "Enter a valid call time" }
  const test = await prisma.labTest.findUnique({ where: { id: String(input.testId) }, select: { id: true } })
  if (!test) return { error: "Test not found" }
  const role = clip(input.role, 60)
  const phone = clip(input.phone, 20)
  const notes = clip(input.notes, 500)
  const detail = [`Informed to: ${informedTo}${role ? ` (${role})` : ""}`, phone && `Phone: ${phone}`, `Read-back: ${input.readBack ? "Yes" : "No"}`, notes && `Notes: ${notes}`]
    .filter(Boolean)
    .join(" · ")
  await prisma.labEvent.create({ data: { testId: test.id, action: "Critical callout", detail, byName: user.name, at } })
  refresh()
  return {}
}
