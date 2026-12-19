"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import type { Prisma } from "@/generated/prisma/client"
import { getLabUserOrNull } from "@/lib/lab/session"
import { isLabHead } from "@/lib/lab/workflow"
import { labModule } from "@/lib/lab/modules"

type Result = { error?: string }

/** The register and user, if this lab login may use it. */
async function access(slug: string) {
  const user = await getLabUserOrNull()
  const mod = labModule(String(slug))
  if (!user || !mod || (mod.head && !isLabHead(user.role))) return null
  return { user, mod }
}
const DENIED = { error: "Your account cannot do this" }
const find = (slug: string, id: string) => prisma.labRecord.findFirst({ where: { id: String(id), kind: slug } })

export async function saveLabRecord(slug: string, id: string | null, input: Record<string, string>): Promise<Result> {
  const a = await access(slug)
  if (!a) return DENIED
  const data: Record<string, string | number> = {}
  for (const field of a.mod.fields) {
    const raw = String(input?.[field.key] ?? "").trim().slice(0, field.type === "textarea" ? 2000 : 200)
    if (!raw) {
      if (field.required) return { error: `${field.label} is required` }
      data[field.key] = ""
      continue
    }
    if (field.type === "number") {
      const n = Number(raw)
      if (!Number.isFinite(n)) return { error: `${field.label} must be a number` }
      // only a z score can be below zero
      if (n < 0 && field.key !== "zScore") return { error: `${field.label} cannot be negative` }
      data[field.key] = n
      continue
    }
    if (field.type === "select" && !field.options!.includes(raw)) return { error: `Choose a valid ${field.label.toLowerCase()}` }
    if (field.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { error: `${field.label} must be a date` }
    data[field.key] = raw
  }
  if (id) {
    const record = await find(a.mod.slug, id)
    if (!record) return { error: "Record not found" }
    await prisma.labRecord.update({ where: { id: record.id }, data: { data: { ...(record.data as Prisma.JsonObject), ...data } } })
  } else {
    await prisma.labRecord.create({ data: { kind: a.mod.slug, data, createdBy: a.user.name } })
  }
  revalidatePath("/lab", "layout")
  return {}
}

export async function setLabRecordStatus(slug: string, id: string, status: string): Promise<Result> {
  const a = await access(slug)
  if (!a) return DENIED
  if (!a.mod.fields.find((f) => f.key === "status")?.options?.includes(status)) return { error: "Unknown status" }
  const record = await find(a.mod.slug, id)
  if (!record) return { error: "Record not found" }
  await prisma.labRecord.update({ where: { id: record.id }, data: { data: { ...(record.data as Prisma.JsonObject), status } } })
  revalidatePath("/lab", "layout")
  return {}
}

export async function deleteLabRecord(slug: string, id: string): Promise<Result> {
  const a = await access(slug)
  if (!a) return DENIED
  const record = await find(a.mod.slug, id)
  if (!record) return { error: "Record not found" }
  await prisma.labRecord.delete({ where: { id: record.id } })
  revalidatePath("/lab", "layout")
  return {}
}
