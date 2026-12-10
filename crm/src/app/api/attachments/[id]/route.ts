import { NextResponse } from "next/server"
import { getCurrentUserOrNull } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { canUseSection, isSection } from "@/lib/sections"
import { viewableInBrowser } from "@/lib/attachments"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Ctx = { params: Promise<{ id: string }> }

async function authorised(id: string) {
  const user = await getCurrentUserOrNull()
  if (!user) return { status: 401 as const }
  const row = await prisma.attachment.findUnique({ where: { id } })
  if (!row) return { status: 404 as const }
  if (!isSection(row.section) || !canUseSection(user, row.section)) return { status: 403 as const }
  return { status: 200 as const, row, user }
}

export async function GET(req: Request, { params }: Ctx) {
  const a = await authorised((await params).id)
  if (a.status !== 200) return new NextResponse(null, { status: a.status })
  const inline = viewableInBrowser(a.row.mimeType) && new URL(req.url).searchParams.get("download") !== "1"
  return new NextResponse(Buffer.from(a.row.data), {
    headers: {
      "Content-Type": a.row.mimeType,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${a.row.fileName.replace(/[^A-Za-z0-9._ -]+/g, "_")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  })
}

export async function DELETE(req: Request, { params }: Ctx) {
  const a = await authorised((await params).id)
  if (a.status !== 200) return new NextResponse(null, { status: a.status })
  if (a.user.role !== "ADMIN" && a.row.uploadedById !== a.user.id) {
    return NextResponse.json({ error: "Only the uploader or an admin can delete this file" }, { status: 403 })
  }
  await prisma.attachment.delete({ where: { id: a.row.id } })
  return NextResponse.json({ ok: true })
}
