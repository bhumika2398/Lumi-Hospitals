import { NextResponse } from "next/server"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { getLabUserOrNull } from "@/lib/lab/session"
import { prisma } from "@/lib/prisma"
import { drawCode128 } from "@/lib/barcode"
import { safe } from "@/lib/pdf/letterhead"
import { calculateAge, patientDisplayName } from "@/lib/format"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MM = 72 / 25.4

/** 50 x 25 mm tube labels, one per sample: barcode, "sample ID (patient ID)", collection time, name, sex/age. */
export async function GET(req: Request) {
  const user = await getLabUserOrNull()
  if (!user) return new NextResponse("Forbidden", { status: 403 })
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 100)
  const tests = await prisma.labTest.findMany({ where: { id: { in: ids } }, include: { order: { include: { patient: true } } } })
  if (!tests.length) return new NextResponse("Not found", { status: 404 })

  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.HelveticaBold)
  for (const sampleId of new Set(tests.map((t) => t.sampleId))) {
    const group = tests.filter((t) => t.sampleId === sampleId)
    const t = group[0]
    const p = t.order.patient
    const page = pdf.addPage([50 * MM, 25 * MM])
    const line = (s: string, y: number, size: number) => {
      let out = safe(s)
      while (out && font.widthOfTextAtSize(out, size) > 46 * MM) out = out.slice(0, -1)
      page.drawText(out, { x: 2 * MM, y: y * MM, size, font })
    }
    const at = (t.collectedAt ?? t.order.createdAt).toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" })
    const age = calculateAge(p.dob)
    drawCode128(page, sampleId, 0, 13.5 * MM, 50 * MM, 10.5 * MM)
    line(`${sampleId} (${p.uhid})`, 10, 8)
    line(at, 7, 7)
    line(`${patientDisplayName(p)} (${p.gender?.[0] ?? "-"}/${age === null ? "-" : `${age} year`})`, 4, 7)
    line(`${t.sampleType}: ${group.map((g) => g.name).join(", ")}`, 1.2, 5.5)
  }
  return new NextResponse(Buffer.from(await pdf.save()), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="sample-labels.pdf"`, "Cache-Control": "private, no-store" } })
}
