import { NextResponse } from "next/server"
import { getCurrentUserOrNull } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { generatePdf } from "@/lib/pdf/documents"
import { patientWithHistory, signatureFor } from "@/lib/pdf/build"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** A doctor's template filled in for one patient, on the letterhead. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUserOrNull()
  if (!user) return new NextResponse("Unauthorized", { status: 401 })
  if (user.role !== "ADMIN" && user.role !== "DOCTOR") return new NextResponse("Forbidden", { status: 403 })

  const url = new URL(req.url)
  const { id } = await params
  const [template, patient] = await Promise.all([
    prisma.doctorTemplate.findUnique({ where: { id }, include: { doctor: true } }),
    prisma.patient.findUnique({ where: { id: url.searchParams.get("patient") ?? "" } }),
  ])
  if (!template || !patient) return new NextResponse("Not found", { status: 404 })
  if (user.role === "DOCTOR" && template.doctorId !== user.id) return new NextResponse("Forbidden", { status: 403 })

  const { bytes } = await generatePdf("sheet", {
    issuedAt: new Date(),
    patient: await patientWithHistory(patient),
    doctor: { name: template.doctor.name, specialization: template.doctor.specialization },
    presentComplaints: template.presentComplaints ?? "",
    historyOfPresentIllness: template.historyOfPresentIllness,
    familyHistory: template.familyHistory,
    generalAdvice: template.generalAdvice,
    signature: await signatureFor(template.doctorId),
  })
  const disposition = url.searchParams.get("download") === "1" ? "attachment" : "inline"
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="Consultation-${patient.uhid}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  })
}
