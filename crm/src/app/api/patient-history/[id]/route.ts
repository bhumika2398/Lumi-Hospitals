import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserOrNull } from "@/lib/auth"
import { getLabUserOrNull } from "@/lib/lab/session"
import { buildPatientHistory } from "@/lib/pdf/patient-history"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const pdfHeaders = (name: string, download: boolean) => ({
  "Content-Type": "application/pdf",
  "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
  "Cache-Control": "private, no-store",
})

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUserOrNull()
  if (!user) return new NextResponse("Unauthorized", { status: 401 })
  const { id } = await params
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) return new NextResponse("Not found", { status: 404 })
  const url = new URL(req.url)
  const download = url.searchParams.get("download") === "1"

  // a saved copy of an earlier print (linked from the patient's documents)
  const saved = url.searchParams.get("saved")
  if (saved) {
    if (user.role === "BILLING") return new NextResponse("Forbidden", { status: 403 })
    const row = await prisma.storedPdf.findFirst({ where: { kind: "history", entityId: saved, patientId: id } })
    if (!row) return new NextResponse("Not found", { status: 404 })
    return new NextResponse(Buffer.from(row.data), { headers: pdfHeaders(row.fileName, download) })
  }

  const inLab = !!(await getLabUserOrNull())
  const built = await buildPatientHistory(id, user, inLab)
  if (!built) return new NextResponse("Not found", { status: 404 })

  // keep a copy in the CRM: one per patient per minute, so viewing and then printing does not store it twice
  try {
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")
    const entityId = `${id}-${stamp}`
    const fileName = `History-${built.uhid}-${stamp}.pdf`
    const title = `Patient history ${new Date().toLocaleDateString("en-IN")}${inLab ? " (lab reports)" : ""}`
    const data = Buffer.from(built.bytes)
    await prisma.storedPdf.upsert({
      where: { kind_entityId: { kind: "history", entityId } },
      create: { kind: "history", entityId, patientId: id, title, fileName, sizeBytes: data.length, data, createdById: user.id },
      update: { title, fileName, sizeBytes: data.length, data },
    })
    const fileUrl = `/api/patient-history/${id}?saved=${entityId}`
    if (!(await prisma.document.findFirst({ where: { patientId: id, fileUrl }, select: { id: true } })))
      await prisma.document.create({ data: { patientId: id, title, category: inLab ? "LAB_REPORT" : "OTHER", fileUrl, fileType: "application/pdf", uploadedById: user.id } })
  } catch {
    console.warn("[history] could not store a copy of the printed history")
  }

  return new NextResponse(Buffer.from(built.bytes), { headers: pdfHeaders(`History-${built.uhid}.pdf`, download) })
}
