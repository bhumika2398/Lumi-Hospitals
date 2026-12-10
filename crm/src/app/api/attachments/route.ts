import { NextResponse } from "next/server"
import { getCurrentUserOrNull } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { canUseSection, isSection } from "@/lib/sections"
import { ATTACHMENT_TYPES, ATTACHMENT_MAX_BYTES } from "@/lib/attachments"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status })
const SELECT = { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true } as const

export async function GET(req: Request) {
  const user = await getCurrentUserOrNull()
  if (!user) return fail("Unauthorized", 401)
  const q = new URL(req.url).searchParams
  const section = q.get("section") ?? ""
  if (!isSection(section) || !canUseSection(user, section)) return fail("Forbidden", 403)
  const files = await prisma.attachment.findMany({ where: { section, entityId: q.get("id") ?? "" }, select: SELECT, orderBy: { createdAt: "desc" } })
  return NextResponse.json(files)
}

export async function POST(req: Request) {
  const user = await getCurrentUserOrNull()
  if (!user) return fail("Unauthorized", 401)
  // Cookie-authenticated upload: only accept it from our own pages.
  const origin = req.headers.get("origin")
  if (origin && new URL(origin).host !== req.headers.get("host")) return fail("Forbidden", 403)

  const form = await req.formData()
  const section = String(form.get("section") ?? "")
  const entityId = String(form.get("id") ?? "").slice(0, 40)
  const file = form.get("file")
  if (!isSection(section) || !canUseSection(user, section)) return fail("Forbidden", 403)
  if (!(file instanceof File) || file.size === 0) return fail("Choose a file first", 400)
  if (file.size > ATTACHMENT_MAX_BYTES) return fail("File is larger than 4 MB", 413)
  // type is decided by the extension, never by what the browser claims
  const ext = file.name.split(".").pop()?.toLowerCase() ?? ""
  const mimeType = ATTACHMENT_TYPES[ext]
  if (!mimeType) return fail("Allowed files: PDF, images, Word, Excel, CSV, text", 415)

  const saved = await prisma.attachment.create({
    data: { section, entityId, fileName: file.name.slice(0, 150), mimeType, sizeBytes: file.size, data: Buffer.from(await file.arrayBuffer()), uploadedById: user.id },
    select: SELECT,
  })
  return NextResponse.json(saved, { status: 201 })
}
