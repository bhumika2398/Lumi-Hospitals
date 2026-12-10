import { NextResponse } from "next/server"
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib"
import { getCurrentUserOrNull } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { drawCode128 } from "@/lib/barcode"
import { CLINIC_INFO } from "@/lib/hospital-info"
import { calculateAge, patientDisplayName } from "@/lib/format"
import { genderLabels } from "@/lib/labels"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MM = 72 / 25.4
const WIDTH = 50 * MM
const HEIGHT = 25 * MM

/** Standard PDF fonts cannot encode characters outside Latin-1; also trims to fit the label. */
function fit(text: string, font: PDFFont, size: number, maxWidth: number) {
  let out = text.replace(/[^\x20-\x7e\xa0-\xff]/g, "?")
  while (out && font.widthOfTextAtSize(out, size) > maxWidth) out = out.slice(0, -1)
  return out
}

export async function GET(req: Request, { params }: { params: Promise<{ patientId: string }> }) {
  const user = await getCurrentUserOrNull()
  if (!user) return new NextResponse("Unauthorized", { status: 401 })

  const { patientId } = await params
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { uhid: true, firstName: true, lastName: true, dob: true, gender: true },
  })
  if (!patient) return new NextResponse("Not found", { status: 404 })

  const url = new URL(req.url)
  const copies = Math.min(20, Math.max(1, Math.floor(Number(url.searchParams.get("copies"))) || 1))

  const pdf = await PDFDocument.create()
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const age = calculateAge(patient.dob)
  const details = [age !== null ? `${age} Y` : "Age -", patient.gender ? genderLabels[patient.gender] : "Sex -"].join(" / ")

  for (let i = 0; i < copies; i++) {
    const page = pdf.addPage([WIDTH, HEIGHT])
    const center = (text: string, y: number, size: number, font: PDFFont) => {
      const value = fit(text, font, size, WIDTH - 4 * MM)
      page.drawText(value, { x: (WIDTH - font.widthOfTextAtSize(value, size)) / 2, y, size, font, color: rgb(0, 0, 0) })
    }
    center(CLINIC_INFO.name, HEIGHT - 4 * MM, 7, bold)
    center(patientDisplayName(patient), HEIGHT - 7.5 * MM, 7.5, bold)
    center(details, HEIGHT - 10.5 * MM, 6.5, regular)
    // Full label width keeps the narrow bar about 0.24 mm, comfortably scannable.
    drawCode128(page, patient.uhid, 0, 4.2 * MM, WIDTH, 9.3 * MM)
    center(patient.uhid, 1.5 * MM, 7, regular)
  }

  const bytes = await pdf.save()
  const disposition = url.searchParams.get("download") === "1" ? "attachment" : "inline"
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `${disposition}; filename="label-${patient.uhid.replace(/[^A-Za-z0-9._-]+/g, "_")}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  })
}
