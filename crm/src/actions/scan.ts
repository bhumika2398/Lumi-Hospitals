"use server"

import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth"
import { calculateAge, patientDisplayName } from "@/lib/format"
import { genderLabels } from "@/lib/labels"

/** Exact UHID lookup for the barcode scan screen. */
export async function findPatientByUhid(code: string) {
  await getCurrentUser()
  const uhid = String(code).trim().toUpperCase()
  if (!uhid) return null

  const patient = await prisma.patient.findUnique({
    where: { uhid },
    select: { id: true, uhid: true, firstName: true, lastName: true, dob: true, gender: true, phone: true },
  })
  if (!patient) return null

  return {
    id: patient.id,
    uhid: patient.uhid,
    name: patientDisplayName(patient),
    age: calculateAge(patient.dob),
    gender: patient.gender ? genderLabels[patient.gender] : null,
    phone: patient.phone,
  }
}
