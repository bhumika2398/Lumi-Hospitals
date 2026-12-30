import { NextResponse } from "next/server"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { getLabUserOrNull } from "@/lib/lab/session"
import { prisma } from "@/lib/prisma"
import { labelSampleIds } from "@/lib/lab/tubes"
import { drawCode128 } from "@/lib/barcode"
import { safe } from "@/lib/pdf/letterhead"
import { calculateAge, patientDisplayName } from "@/lib/format"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MM = 72 / 25.4

/**
 * 50 x 25 mm tube labels, one per blood tube (serum, EDTA, fluoride, citrate: at most 4 per bill):
 * name, barcode, "sample ID (patient ID)", collection time with sex / age.
 */
export async function GET(req: Request) {
  const user = await getLabUserOrNull()
  if (!user) return new NextResponse("Forbidden", { status: 403 })
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 100)
  const tests = await prisma.labTest.findMany({ where: { id: { in: ids } }, include: { order: { include: { patient: true } } } })
  if (!tests.length) return new NextResponse("Not found", { status: 404 })

  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.HelveticaBold)
  const mono = await pdf.embedFont(StandardFonts.Courier)
  // one label per blood tube and never more than four per bill, however many tests were billed
  const orders = [...new Set(tests.map((t) => t.orderId))]
  const labels = new Set(orders.flatMap((o) => labelSampleIds(tests.filter((t) => t.orderId === o)).map((id) => `${o}|${id}`)))
  for (const key of labels) {
    const group = tests.filter((t) => `${t.orderId}|${t.sampleId}` === key)
    const t = group[0]
    const p = t.order.patient
    const page = pdf.addPage([50 * MM, 25 * MM])
    // shrinks the text until it fits the 46 mm printable width
    const line = (s: string, y: number, size: number, f = font) => {
      const out = safe(s)
      let fit = size
      while (fit > 4.5 && f.widthOfTextAtSize(out, fit) > 46 * MM) fit -= 0.25
      page.drawText(out, { x: 2 * MM, y: y * MM, size: fit, font: f })
    }
    const when = t.collectedAt ?? t.order.createdAt
    const at = `${when.toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" })} ${when.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })}`
    const age = calculateAge(p.dob)
    line(patientDisplayName(p), 20.2, 11)
    drawCode128(page, t.sampleId, 0, 9.8 * MM, 50 * MM, 9.5 * MM)
    line(`${t.sampleId} (${p.uhid})`, 6.4, 9)
    line(`${at} (${p.gender?.[0] ?? "-"}/${age === null ? "-" : `${age} years`})`, 2.6, 7, mono)
  }
  return new NextResponse(Buffer.from(await pdf.save()), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="sample-labels.pdf"`, "Cache-Control": "private, no-store" } })
}
