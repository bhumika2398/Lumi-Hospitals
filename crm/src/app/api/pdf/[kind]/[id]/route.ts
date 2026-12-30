import { NextResponse } from "next/server"
import { getCurrentUserOrNull } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import type { PdfKind } from "@/lib/pdf/documents"
import { build, PDF_KINDS } from "@/lib/pdf/build"
import { getLabUserOrNull } from "@/lib/lab/session"
import { isLabRole } from "@/lib/permissions"
import { storePdf } from "@/lib/pdf/store"
import type { StaffRole } from "@/generated/prisma/client"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// Who may fetch which document. ADMIN can open everything. Others only what their job needs;
// doctors only the clinical documents they authored. Signed-out callers never get anything.
const ALLOWED: Record<PdfKind, StaffRole[]> = {
  prescription: ["ADMIN", "DOCTOR"],
  certificate: ["ADMIN", "DOCTOR"],
  report: ["ADMIN", "DOCTOR", "RECEPTIONIST", "LAB_HEAD", "LAB_TECHNICIAN"], // reception: lab reports only, checked below
  bill: ["ADMIN", "BILLING", "RECEPTIONIST", "LAB_HEAD", "LAB_TECHNICIAN"],
  receipt: ["ADMIN", "BILLING", "RECEPTIONIST"],
  refund: ["ADMIN", "BILLING"],
  sheet: ["ADMIN", "DOCTOR"],
}
const ID_RE = /^[A-Za-z0-9_-]{6,40}$/

export async function GET(req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const crmUser = await getCurrentUserOrNull()
  if (!crmUser) return new NextResponse("Unauthorized", { status: 401 })

  const { kind, id } = await params
  // saved patient-history prints are served by their own route (entity id = <patientId>-<timestamp>)
  if (kind === "history" && ID_RE.test(id) && id.lastIndexOf("-") > 0) {
    const q = new URL(req.url).searchParams.get("download") === "1" ? "&download=1" : ""
    return NextResponse.redirect(new URL(`/api/patient-history/${id.slice(0, id.lastIndexOf("-"))}?saved=${id}${q}`, req.url))
  }
  // Invoices and reports opened from inside the Laboratory are checked against the lab portal sign-in.
  const labUser = kind === "bill" || kind === "report" ? await getLabUserOrNull() : null
  const isLabDocument = !!labUser && !!(await prisma.labOrder.findFirst({ where: kind === "bill" ? { billId: id } : { tests: { some: { reportId: id } } }, select: { id: true } }))
  const user = labUser && isLabDocument ? labUser : crmUser
  if (!PDF_KINDS.includes(kind as PdfKind) || !ID_RE.test(id)) return new NextResponse("Not found", { status: 404 })
  if (!ALLOWED[kind as PdfKind].includes(user.role)) return new NextResponse("Forbidden", { status: 403 })

  const url = new URL(req.url)
  const download = url.searchParams.get("download") === "1"
  const asAttachment = (name: string) => `${download ? "attachment" : "inline"}; filename="${name.replace(/[^A-Za-z0-9._-]+/g, "_")}.pdf"`
  const send = (bytes: Uint8Array, name: string) =>
    new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(bytes.length),
        "Content-Disposition": asAttachment(name),
        "Cache-Control": "private, no-store",
      },
    })

  // Admin Documents page: serve the exact copy stored in the database.
  if (url.searchParams.get("stored") === "1") {
    if (user.role !== "ADMIN") return new NextResponse("Forbidden", { status: 403 })
    const row = await prisma.storedPdf.findUnique({ where: { kind_entityId: { kind, entityId: id } } })
    if (!row) return new NextResponse("Not found", { status: 404 })
    return send(row.data, row.fileName)
  }

  let built
  try {
    built = await build(kind as PdfKind, id)
  } catch {
    return new NextResponse("Could not generate document", { status: 500 })
  }
  if (!built) return new NextResponse("Not found", { status: 404 })
  // Lab reports are handled by the lab desk, so any doctor may open them and reception may print them.
  const labReport = kind === "report" && built.category === "LAB_REPORT"
  if (user.role === "DOCTOR" && built.doctorId !== user.id && !labReport) return new NextResponse("Forbidden", { status: 403 })
  if (user.role === "RECEPTIONIST" && kind === "report" && !labReport) return new NextResponse("Forbidden", { status: 403 })

  // Lab logins: lab reports, and bills raised by the laboratory, nothing else.
  if (isLabRole(user.role)) {
    const allowed = kind === "bill" ? !!(await prisma.labOrder.findUnique({ where: { billId: id }, select: { id: true } })) : labReport
    if (!allowed) return new NextResponse("Forbidden", { status: 403 })
  }

  const { bytes } = built.result
  await storePdf({ kind: kind as PdfKind, id, patientId: built.patientId, bytes, title: built.title, fileName: built.filename, category: built.category, uploadedById: user.id })
  return send(bytes, built.filename)
}
