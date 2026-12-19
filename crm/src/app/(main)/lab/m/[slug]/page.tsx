import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { isLabHead } from "@/lib/lab/workflow"
import { labModule } from "@/lib/lab/modules"
import { RegisterModule } from "@/components/lab/register-module/register-module"

export default async function LabModulePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ new?: string }> }) {
  const user = await getLabUser()
  const mod = labModule((await params).slug)
  if (!mod) notFound()
  if (mod.head && !isLabHead(user.role)) return <p className="rounded-lg border p-4 text-sm">{mod.title} is only for the lab head.</p>

  const openNew = !!(await searchParams).new
  const records = await prisma.labRecord.findMany({ where: { kind: mod.slug }, orderBy: { createdAt: "desc" } })
  return <RegisterModule key={`${mod.slug}-${openNew}`} openNew={openNew} slug={mod.slug} records={records.map((r) => ({ id: r.id, data: (r.data ?? {}) as Record<string, unknown>, createdBy: r.createdBy }))} />
}
