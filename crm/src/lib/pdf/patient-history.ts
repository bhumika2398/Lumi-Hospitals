import "server-only"
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import { prisma } from "@/lib/prisma"
import { build } from "@/lib/pdf/build"
import { BUNDLE_ALLOWED, bundleIds } from "@/lib/pdf/bundle"
import type { PdfKind } from "@/lib/pdf/documents"
import { ageText, buildLabReports } from "@/lib/pdf/lab-report"
import { BODY, LetterheadDoc, safe, wrapText } from "@/lib/pdf/letterhead"
import { panelByKey } from "@/lib/lab/templates"
import { STAGE_LABEL, type Stage } from "@/lib/lab/workflow"
import type { StaffRole } from "@/generated/prisma/client"

const day = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" })

/**
 * One PDF with a patient's whole record: a numbered test summary, then every report and document the
 * signed-in person is allowed to open, then the visit history. Each role sees the same kinds it can already open one by one.
 */
export async function buildPatientHistory(patientId: string, user: { id: string; role: StaffRole }, inLab: boolean) {
  const patient = await prisma.patient.findUnique({ where: { id: patientId } })
  if (!patient) return null

  const labAllowed = inLab || ["ADMIN", "DOCTOR", "RECEPTIONIST"].includes(user.role)
  const may = (kind: PdfKind) => BUNDLE_ALLOWED[kind].includes(user.role)

  const [orders, appointments, bills, files] = await Promise.all([
    labAllowed ? prisma.labOrder.findMany({ where: { patientId }, include: { tests: { include: { report: { include: { labResults: true } } } } }, orderBy: { createdAt: "desc" } }) : [],
    prisma.appointment.findMany({ where: { patientId }, include: { doctor: true }, orderBy: { scheduledAt: "desc" } }),
    may("bill") || inLab ? prisma.bill.findMany({ where: { patientId, status: { not: "CANCELLED" } }, orderBy: { issuedAt: "desc" } }) : [],
    prisma.attachment.findMany({ where: { entityId: patientId }, select: { fileName: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
  ])

  const fullName = [patient.firstName, patient.lastName].filter(Boolean).join(" ")
  const identity = `UHID: ${patient.uhid}    Age / Gender: ${ageText(patient.dob)} / ${patient.gender ? patient.gender[0] + patient.gender.slice(1).toLowerCase() : "-"}    Blood group: ${patient.bloodGroup && patient.bloodGroup !== "UNKNOWN" ? patient.bloodGroup.replace("_", " ") : "-"}`

  /** a letterhead document that text and table rows are written down, page after page */
  async function writer() {
    const doc = await LetterheadDoc.create({ title: `Patient history ${patient!.uhid}` })
    const { regular, bold } = doc.fonts
    let page!: PDFPage
    let y = 0
    const newPage = () => {
      page = doc.addPage().page
      y = BODY.top - 12
    }
    const room = (need: number) => {
      if (y - need < BODY.top - BODY.height + 10) newPage()
    }
    const line = (text: string, font: PDFFont = regular, size = 9.5) => {
      for (const part of wrapText(safe(text), font, size, BODY.width - 8)) {
        room(size + 5)
        page.drawText(part, { x: BODY.x + 4, y, size, font })
        y -= size + 5
      }
    }
    const heading = (text: string) => {
      y -= 8
      line(text, bold, 11)
    }
    const row = (cells: string[], widths: number[], font: PDFFont = regular) => {
      const lines = cells.map((cell, i) => cell.split("\n").flatMap((part) => wrapText(safe(part), font, 9, widths[i] * BODY.width - 8)))
      const h = Math.max(...lines.map((l) => l.length)) * 11 + 5
      room(h)
      let x: number = BODY.x
      lines.forEach((list, i) => {
        const w = widths[i] * BODY.width
        page.drawRectangle({ x, y: y - h, width: w, height: h, borderColor: rgb(0.45, 0.42, 0.42), borderWidth: 0.6 })
        list.forEach((part, j) => page.drawText(part, { x: x + 4, y: y - 11 - j * 11, size: 9, font }))
        x += w
      })
      y -= h
    }
    newPage()
    return { doc, bold, line, heading, row }
  }

  const out = await PDFDocument.create()
  out.setTitle(`Patient history ${patient.uhid}`)
  const append = async (bytes: Uint8Array) => {
    const src = await PDFDocument.load(bytes)
    for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p)
  }

  /** one line for each value, in the order of the report format; reports written as text show the text */
  const resultOf = (t: (typeof orders)[number]["tests"][number]) => {
    const order = panelByKey(t.panelKey)?.rows.map((r) => r.name) ?? []
    const rank = (name: string) => order.indexOf(name) + 1 || order.length + 1
    const values = [...(t.report?.labResults ?? [])]
      .filter((r) => r.value.trim())
      .sort((a, b) => rank(a.testName) - rank(b.testName))
      .map((r) => `${r.testName}: ${r.value}${r.unit ? ` ${r.unit}` : ""}${r.flag === "LOW" ? "  (L)" : r.flag === "HIGH" ? "  (H)" : r.flag === "CRITICAL" ? "  (C)" : ""}`)
    const written = t.report?.findings?.trim()
    return [...values, ...(written ? [written] : [])].join("\n") || "-"
  }

  // ---- numbered summary of every test, newest visit first ----
  const tests = orders.flatMap((o) => o.tests.map((t) => ({ ...t, visit: o.createdAt })))
  // from the laboratory, only the test reports are printed: no summary page and no invoices
  if (tests.length && !inLab) {
    const first = await writer()
    first.line("TEST SUMMARY", first.bold, 14)
    first.line(`Name: ${fullName}`, first.bold)
    first.line(identity)
    const widths = [0.07, 0.14, 0.22, 0.42, 0.15]
    first.row(["S.No", "Date", "Test", "Result", "Status"], widths, first.bold)
    tests.forEach((t, i) => first.row([String(i + 1), day(t.visit), `${t.name}\nSample ${t.sampleId}`, resultOf(t), STAGE_LABEL[t.stage as Stage] ?? t.stage], widths))
    await append(await first.doc.finish())
  }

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
  for (const kind of inLab ? [] : kinds) {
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
