import { NextResponse } from "next/server"
import { getCurrentUserOrNull } from "@/lib/auth"
import { canUseSection, isSection, SECTIONS, type SectionMeta } from "@/lib/sections"
import { sectionData } from "@/lib/pdf/section-data"
import { buildListPdf } from "@/lib/pdf/documents"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET /api/section/<key>?id=&download=1 — one CRM section as a PDF on the Lumi letterhead. */
export async function GET(req: Request, { params }: { params: Promise<{ section: string }> }) {
  const user = await getCurrentUserOrNull()
  if (!user) return new NextResponse("Unauthorized", { status: 401 })
  const { section } = await params
  if (!isSection(section)) return new NextResponse("Not found", { status: 404 })
  if (!canUseSection(user, section)) return new NextResponse("Forbidden", { status: 403 })

  const url = new URL(req.url)
  const id = url.searchParams.get("id") ?? ""
  const meta: SectionMeta = SECTIONS[section]
  if (meta.needsId && !/^[A-Za-z0-9_-]{6,40}$/.test(id)) return new NextResponse("Not found", { status: 404 })

  const data = await sectionData(section, id, user)
  if (!data) return new NextResponse("Not found", { status: 404 })
  const bytes = await buildListPdf(data)
  const name = [data.title, data.patient?.uhid].filter(Boolean).join("-").replace(/[^A-Za-z0-9._-]+/g, "_")
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${url.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  })
}
