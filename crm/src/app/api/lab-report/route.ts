import { NextResponse } from "next/server"
import { getLabUserOrNull } from "@/lib/lab/session"
import { buildLabReports } from "@/lib/pdf/lab-report"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** /api/lab-report?ids=a,b&letterhead=0&download=1 */
export async function GET(req: Request) {
  const user = await getLabUserOrNull()
  if (!user) return new NextResponse("Sign in to the laboratory first", { status: 401 })

  const q = new URL(req.url).searchParams
  const ids = (q.get("ids") ?? "").split(",").filter(Boolean).slice(0, 40)
  const bytes = ids.length ? await buildLabReports(ids, { letterhead: q.get("letterhead") !== "0" }) : null
  if (!bytes) return new NextResponse("No results saved yet", { status: 404 })
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${q.get("download") === "1" ? "attachment" : "inline"}; filename="lab-report.pdf"`,
      "Cache-Control": "private, no-store",
    },
  })
}
