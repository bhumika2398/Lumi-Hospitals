import { NextResponse } from "next/server"
import { getLabUserOrNull } from "@/lib/lab/session"
import { buildLabTrends, TREND_TYPES, type TrendType } from "./build"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** /api/lab-trends?patientId=&type=v2|compact|report|smart&hours=&letterhead=0&test=&upto= */
export async function GET(req: Request) {
  if (!(await getLabUserOrNull())) return new NextResponse("Sign in to the laboratory first", { status: 401 })
  const q = new URL(req.url).searchParams
  const type = (TREND_TYPES as readonly string[]).includes(q.get("type") ?? "") ? (q.get("type") as TrendType) : "report"
  const num = (k: string) => Math.max(0, Math.min(1000, Math.floor(Number(q.get(k)) || 0)))
  const bytes = await buildLabTrends(q.get("patientId") ?? "", { type, hours: num("hours"), upto: num("upto"), test: q.get("test") ?? undefined, letterhead: q.get("letterhead") !== "0" })
  if (!bytes) return new NextResponse("No results saved yet", { status: 404 })
  return new NextResponse(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="lab-trends-${type}.pdf"`, "Cache-Control": "private, no-store" },
  })
}
