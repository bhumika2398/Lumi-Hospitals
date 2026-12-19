import "server-only"
import { PDFDocument, type PDFFont, type PDFPage } from "pdf-lib"
import { prisma } from "@/lib/prisma"
import { build } from "@/lib/pdf/build"
import { BUNDLE_ALLOWED, bundleIds } from "@/lib/pdf/bundle"
import type { PdfKind } from "@/lib/pdf/documents"
import { ageText, buildLabReports } from "@/lib/pdf/lab-report"
import { BODY, LetterheadDoc, safe, wrapText } from "@/lib/pdf/letterhead"
import { STAGE_LABEL, type Stage } from "@/lib/lab/workflow"
import type { StaffRole } from "@/generated/prisma/client"

const day = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" })

/**
 * One PDF with a patient's whole record: summary and visit history, then every report and document the
 * signed-in person is allowed to open. Each role sees the same kinds it can already open one by one.
 */
export async function buildPatientHistory(patientId: string, user: { id: string; role: StaffRole }, inLab: boolean) {
  const patient = await prisma.patient.findUnique({ where: { id: patientId } })
  if (!patient) return null

  const labAllowed = inLab || ["ADMIN", "DOCTOR", "RECEPTIONIST"].includes(user.role)
  const may = (kind: PdfKind) => BUNDLE_ALLOWED[kind].includes(user.role)

  const [orders, appointments, bills, files] = await Promise.all([
    labAllowed ? prisma.labOrder.findMany({ where: { patientId }, include: { tests: true }, orderBy: { createdAt: "desc" } }) : [],
    prisma.appointment.findMany({ where: { patientId }, include: { doctor: true }, orderBy: { scheduledAt: "desc" } }),
    may("bill") || inLab ? prisma.bill.findMany({ where: { patientId, status: { not: "CANCELLED" } }, orderBy: { issuedAt: "desc" } }) : [],
    prisma.attachment.findMany({ where: { entityId: patientId }, select: { fileName: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
  ])

  // ---- summary pages ----
  const doc = await LetterheadDoc.create({ title: `Patient history ${patient.uhid}` })
  const { regular, bold } = doc.fonts
  let page!: PDFPage
  let y = 0
  const newPage = () => {
    page = doc.addPage().page
    y = BODY.top - 12
  }
  const line = (text: string, font: PDFFont = regular, size = 9.5) => {
    for (const part of wrapText(safe(text), font, size, BODY.width - 8)) {
      if (y < BODY.top - BODY.height + 20) newPage()
      page.drawText(part, { x: BODY.x + 4, y, size, font })
      y -= size + 5
    }
  }
  const heading = (text: string) => {
    y -= 8
    line(text, bold, 11)
  }

  newPage()
  line("PATIENT HISTORY", bold, 14)
  line(`Name: ${[patient.firstName, patient.lastName].filter(Boolean).join(" ")}`, bold)
  line(`UHID: ${patient.uhid}    Age / Gender: ${ageText(patient.dob)} / ${patient.gender ? patient.gender[0] + patient.gender.slice(1).toLowerCase() : "-"}    Blood group: ${patient.bloodGroup && patient.bloodGroup !== "UNKNOWN" ? patient.bloodGroup.replace("_", " ") : "-"}`)
  line(`Contact: ${patient.phone}${patient.email ? `    Email: ${patient.email}` : ""}`)
  const address = [patient.addressLine1, patient.city, patient.state].filter(Boolean).join(", ")
  if (address) line(`Address: ${address}`)

  if (orders.length) {
    heading(`Laboratory visits (${orders.length})`)
    for (const o of orders) {
      line(`${day(o.createdAt)}   ${o.orderNo}   ${o.organisation}   Referral: ${o.referrer}`, bold)
      for (const t of o.tests) line(`      ${t.name}   Sample ${t.sampleId}   ${STAGE_LABEL[t.stage as Stage] ?? t.stage}`)
    }
  }
  if (appointments.length) {
    heading(`Appointments (${appointments.length})`)
    for (const a of appointments) line(`${day(a.scheduledAt)}   ${a.doctor.name}   ${a.status}${a.reason ? `   ${a.reason}` : ""}`)
  }
  if (bills.length) {
    heading(`Bills (${bills.length})`)
    for (const b of bills) line(`${day(b.issuedAt)}   ${b.billNumber}   Rs. ${Number(b.netAmount).toFixed(2)}   Due Rs. ${Number(b.balanceDue).toFixed(2)}`)
  }
  if (files.length) {
    heading(`Uploaded files (${files.length}) - open these from the patient record`)
    for (const f of files) line(`${day(f.createdAt)}   ${f.fileName}`)
  }

  const out = await PDFDocument.create()
  out.setTitle(`Patient history ${patient.uhid}`)
  const append = async (bytes: Uint8Array) => {
    const src = await PDFDocument.load(bytes)
    for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p)
  }
  await append(await doc.finish())

  // ---- every lab report that has results, newest visit first (unsigned ones are marked as such) ----
  const labReportIds = new Set<string>()
  for (const o of orders) {
    const tests = o.tests.filter((t) => t.reportId && t.stage !== "CANCELLED" && t.stage !== "REJECTED")
    if (!tests.length) continue
    tests.forEach((t) => labReportIds.add(t.reportId!))
    const bytes = await buildLabReports(tests.map((t) => t.id), { letterhead: true })
    if (bytes) await append(bytes)
  }

  // ---- other documents ----
  const kinds: PdfKind[] = ["report", "prescription", "sheet", "certificate", "bill", "receipt", "refund"]
  for (const kind of kinds) {
    let ids: string[] = []
    if (may(kind)) ids = await bundleIds(kind, user.role, user.id, { patientId })
    else if (kind === "bill" && inLab) ids = bills.filter((b) => orders.some((o) => o.billId === b.id)).map((b) => b.id)
    for (const id of ids) {
      if (kind === "report" && labReportIds.has(id)) continue
      const built = await build(kind, id).catch(() => null)
      if (built) await append(built.result.bytes)
    }
  }

  return { bytes: await out.save({ useObjectStreams: true }), uhid: patient.uhid }
}
