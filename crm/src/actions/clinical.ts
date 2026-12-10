"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireRole } from "@/lib/auth"
import { prescriptionSchema, type PrescriptionInput } from "@/lib/validations/emr"

const text = z.string().trim().max(5000).optional()
const sheetSchema = z.object({
  presentComplaints: z.string().trim().min(1, "Present complaints are required").max(5000),
  historyOfPresentIllness: text,
  familyHistory: text,
  generalAdvice: text,
})
export type SheetInput = z.infer<typeof sheetSchema>

/** A doctor always writes under their own name; an admin must say which doctor. */
async function resolveDoctor(doctorId: string) {
  const user = await requireRole("ADMIN", "DOCTOR")
  if (user.role === "DOCTOR") return user.id
  const doctor = await prisma.user.findFirst({ where: { id: doctorId, role: "DOCTOR", active: true }, select: { id: true } })
  return doctor?.id ?? null
}

export async function createClinicalSheet(patientId: string, doctorId: string, input: SheetInput): Promise<{ error?: string; id?: string }> {
  const parsed = sheetSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const doctor = await resolveDoctor(doctorId)
  if (!doctor) return { error: "Choose a doctor" }
  const d = parsed.data
  const sheet = await prisma.clinicalSheet.create({
    data: {
      patientId,
      doctorId: doctor,
      presentComplaints: d.presentComplaints,
      historyOfPresentIllness: d.historyOfPresentIllness || null,
      familyHistory: d.familyHistory || null,
      generalAdvice: d.generalAdvice || null,
    },
  })
  revalidatePath(`/patients/${patientId}`)
  return { id: sheet.id }
}

export async function createPatientPrescription(patientId: string, doctorId: string, input: PrescriptionInput): Promise<{ error?: string }> {
  const parsed = prescriptionSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const doctor = await resolveDoctor(doctorId)
  if (!doctor) return { error: "Choose a doctor" }
  await prisma.prescription.create({
    data: {
      patientId,
      doctorId: doctor,
      diagnosis: parsed.data.diagnosis || null,
      notes: parsed.data.notes || null,
      items: { create: parsed.data.items },
    },
  })
  revalidatePath(`/patients/${patientId}`)
  return {}
}

export async function createConsultationTemplate(doctorId: string, name: string, input: SheetInput) {
  const title = name.trim()
  if (!title) return { error: "Template name is required" }
  const parsed = sheetSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const doctor = await resolveDoctor(doctorId)
  if (!doctor) return { error: "Choose a doctor" }
  const d = parsed.data
  const template = await prisma.doctorTemplate.create({
    data: {
      doctorId: doctor,
      name: title,
      type: "CONSULTATION",
      presentComplaints: d.presentComplaints,
      historyOfPresentIllness: d.historyOfPresentIllness || null,
      familyHistory: d.familyHistory || null,
      generalAdvice: d.generalAdvice || null,
    },
  })
  revalidatePath("/templates")
  return { template }
}
