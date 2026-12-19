"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { getLabUserOrNull } from "@/lib/lab/session"
import { logAudit } from "@/lib/audit"
import { generateReceiptNumber, generateUHID } from "@/lib/sequence"
import { isLabHead } from "@/lib/lab/workflow"
import { findPatients, patientInfo } from "@/components/lab/registration/server"
import type { History, PatientHit, PatientInfo } from "@/components/lab/registration/shared"

const DENIED = "Your account cannot do this"
const clip = (s: unknown, n = 200) => String(s ?? "").trim().slice(0, n)
const refresh = () => revalidatePath("/lab", "layout")

export interface PatientDetails {
  name: string
  gender: "MALE" | "FEMALE" | "OTHER"
  dob: string
  phone: string
  email?: string
}

function checkDetails(input: PatientDetails) {
  const [firstName, ...rest] = clip(input.name, 120).split(/\s+/)
  const phone = clip(input.phone, 20).replace(/[\s-]/g, "").replace(/^\+91/, "")
  const email = clip(input.email, 120)
  const dob = /^\d{4}-\d{2}-\d{2}$/.test(input.dob) ? new Date(input.dob) : null
  if (!firstName) return { error: "Enter the patient name" }
  if (!["MALE", "FEMALE", "OTHER"].includes(input.gender)) return { error: "Choose the gender" }
  if (!dob || Number.isNaN(dob.getTime()) || dob > new Date() || dob.getFullYear() < 1890) return { error: "Enter a valid age or date of birth" }
  if (!/^\d{10}$/.test(phone)) return { error: "Contact number must be 10 digits" }
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return { error: "Email is not valid" }
  return { data: { firstName, lastName: rest.join(" ") || null, gender: input.gender, dob, phone, email: email || null } }
}

async function insertPatient(data: NonNullable<ReturnType<typeof checkDetails>["data"]>, user: NonNullable<Awaited<ReturnType<typeof getLabUserOrNull>>>) {
  return prisma.$transaction(async (tx) => {
    const patient = await tx.patient.create({
      data: { ...data, uhid: await generateUHID(tx), registeredById: user.id, communicationPreference: { create: { preferredChannel: "SMS" } } },
    })
    await logAudit({ action: "PATIENT_CREATED", entityType: "Patient", entityId: patient.id, metadata: { uhid: patient.uhid, source: "laboratory" }, userId: user.id, userName: user.name, userRole: user.role, tx })
    return patient
  })
}

export async function searchPatients(q: string): Promise<PatientHit[]> {
  if (!(await getLabUserOrNull())) return []
  const term = clip(q, 80)
  return term.length < 2 ? [] : findPatients(term)
}

export async function loadPatient(id: string): Promise<PatientInfo | null> {
  if (!(await getLabUserOrNull())) return null
  return patientInfo(clip(id, 40))
}

export async function registerPatient(input: PatientDetails, force = false): Promise<{ error?: string; id?: string; duplicate?: { id: string; label: string } }> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  const { data, error } = checkDetails(input)
  if (!data) return { error }
  if (!force) {
    const same = await prisma.patient.findFirst({ where: { phone: data.phone, firstName: { equals: data.firstName, mode: "insensitive" } } })
    if (same) return { duplicate: { id: same.id, label: `${same.firstName} ${same.lastName ?? ""} (${same.uhid})` } }
  }
  const patient = await insertPatient(data, user)
  revalidatePath("/patients")
  return { id: patient.id }
}

/** Update Existing tab: patient details, plus the lab identifiers kept on the latest lab order. */
export async function updatePatientDetails(
  id: string,
  input: PatientDetails,
  lab: { mrn: string; nationalId: string; designation: string; phoneBelongsTo: string; whatsapp: boolean; medicalHistory: History },
): Promise<{ error?: string }> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  const { data, error } = checkDetails(input)
  if (!data) return { error }
  const patient = await prisma.patient.findUnique({ where: { id }, include: { labOrders: { orderBy: { createdAt: "desc" }, take: 1 } } })
  if (!patient) return { error: "Patient not found" }
  await prisma.patient.update({ where: { id }, data })
  const last = patient.labOrders[0]
  if (last) {
    await prisma.labOrder.update({
      where: { id: last.id },
      data: {
        mrn: clip(lab.mrn, 60) || null,
        nationalId: clip(lab.nationalId, 60) || null,
        designation: clip(lab.designation, 10) || null,
        phoneBelongsTo: lab.phoneBelongsTo === "RELATIVE" ? "RELATIVE" : "PATIENT",
        whatsapp: !!lab.whatsapp,
        medicalHistory: Object.fromEntries(Object.entries(lab.medicalHistory ?? {}).slice(0, 20).map(([k, v]) => [clip(k, 40), clip(v, 300)])),
      },
    })
  }
  await logAudit({ action: "PATIENT_UPDATED", entityType: "Patient", entityId: id, metadata: { source: "laboratory" }, userId: user.id, userName: user.name, userRole: user.role })
  refresh()
  return {}
}

export async function bulkRegister(csv: string): Promise<{ error?: string; created: string[]; failed: string[] }> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED, created: [], failed: [] }
  const lines = String(csv).split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (lines[0]?.toLowerCase().startsWith("name,")) lines.shift()
  if (!lines.length) return { error: "Paste at least one row", created: [], failed: [] }
  if (lines.length > 200) return { error: "At most 200 rows at a time", created: [], failed: [] }
  const created: string[] = []
  const failed: string[] = []
  for (const [i, line] of lines.entries()) {
    const [name = "", g = "", age = "", phone = ""] = line.split(",").map((c) => c.replace(/^"|"$/g, "").trim())
    const gender = /^m(ale)?$/i.test(g) ? "MALE" : /^f(emale)?$/i.test(g) ? "FEMALE" : /^o(ther)?$/i.test(g) ? "OTHER" : null
    const years = /^\d{1,3}$/.test(age) && Number(age) < 130 ? Number(age) : null
    const fail = (why: string) => failed.push(`Row ${i + 1} (${name || "no name"}): ${why}`)
    if (!gender) { fail("gender must be male, female or other"); continue }
    if (years === null) { fail("age must be a number of years"); continue }
    const d = new Date()
    d.setFullYear(d.getFullYear() - years)
    const { data, error } = checkDetails({ name, gender, dob: d.toISOString().slice(0, 10), phone })
    if (!data) { fail(error!); continue }
    if (await prisma.patient.findFirst({ where: { phone: data.phone, firstName: { equals: data.firstName, mode: "insensitive" } }, select: { id: true } })) { fail("already registered"); continue }
    const p = await insertPatient(data, user)
    created.push(`${p.uhid} ${name}`)
  }
  revalidatePath("/patients")
  return { created, failed }
}

export type DueMethod = "CASH" | "CARD" | "UPI" | "NET_BANKING"

export async function collectDue(billId: string, amount: number, method: DueMethod, reference?: string): Promise<{ error?: string }> {
  const user = await getLabUserOrNull()
  if (!user) return { error: DENIED }
  const value = Math.round(Number(amount) * 100) / 100
  if (!(value > 0)) return { error: "Enter an amount" }
  if (!["CASH", "CARD", "UPI", "NET_BANKING"].includes(method)) return { error: "Choose a payment mode" }
  if (!(await prisma.labOrder.findUnique({ where: { billId }, select: { id: true } }))) return { error: "Not a laboratory bill" }
  const ok = await prisma.$transaction(async (tx) => {
    // the balance condition is part of the update so two counters cannot collect the same due
    const { count } = await tx.bill.updateMany({
      where: { id: billId, status: { in: ["PENDING", "PARTIALLY_PAID"] }, balanceDue: { gte: value } },
      data: { amountPaid: { increment: value }, balanceDue: { decrement: value } },
    })
    if (!count) return false
    const bill = await tx.bill.findUniqueOrThrow({ where: { id: billId } })
    await tx.bill.update({ where: { id: billId }, data: { status: Number(bill.balanceDue) <= 0 ? "PAID" : "PARTIALLY_PAID" } })
    const cashSession = method === "CASH" ? await tx.cashSession.findFirst({ where: { status: "OPEN" }, orderBy: { openedAt: "desc" } }) : null
    await tx.payment.create({
      data: { receiptNumber: await generateReceiptNumber(tx), patientId: bill.patientId, billId, amount: value, method, referenceNumber: clip(reference, 40) || null, receivedById: user.id, cashSessionId: cashSession?.id ?? null },
    })
    return true
  })
  if (!ok) return { error: "Amount is more than the due, or the bill is closed" }
  await logAudit({ action: "PAYMENT_RECORDED", entityType: "Bill", entityId: billId, metadata: { amount: value, method, source: "laboratory" }, userId: user.id, userName: user.name, userRole: user.role })
  refresh()
  return {}
}

export async function setTestPrice(name: string, price: number, department: string): Promise<{ error?: string }> {
  const user = await getLabUserOrNull()
  if (!user || !isLabHead(user.role)) return { error: "Only the lab head can set prices" }
  const title = clip(name, 120)
  const value = Math.round(Number(price) * 100) / 100
  if (!title || !(value >= 0) || value > 1_000_000) return { error: "Enter a valid price" }
  const found = await prisma.rateItem.findFirst({ where: { category: "LAB", name: { equals: title, mode: "insensitive" } } })
  if (found) await prisma.rateItem.update({ where: { id: found.id }, data: { price: value, active: true } })
  else await prisma.rateItem.create({ data: { category: "LAB", name: title, price: value, group: clip(department, 60) || null } })
  refresh()
  return {}
}
