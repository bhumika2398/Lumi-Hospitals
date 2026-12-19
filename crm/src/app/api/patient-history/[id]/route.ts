import { NextResponse } from "next/server"
import { getCurrentUserOrNull } from "@/lib/auth"
import { getLabUserOrNull } from "@/lib/lab/session"
import { buildPatientHistory } from "@/lib/pdf/patient-history"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUserOrNull()
  if (!user) return new NextResponse("Unauthorized", { status: 401 })
  const { id } = await params
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) return new NextResponse("Not found", { status: 404 })

  const built = await buildPatientHistory(id, user, !!(await getLabUserOrNull()))
  if (!built) return new NextResponse("Not found", { status: 404 })

  const download = new URL(req.url).searchParams.get("download") === "1"
  return new NextResponse(Buffer.from(built.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="History-${built.uhid}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  })
}
