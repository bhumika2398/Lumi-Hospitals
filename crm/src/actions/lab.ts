"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth"
import { canAccess } from "@/lib/permissions"
import { generateLabNumber } from "@/lib/sequence"
import { queueForReview } from "@/lib/lab/queue"
import { panelByKey, refFor, flagFor, GROUP_LABEL, type SampleGroup } from "@/lib/lab/templates"

export async function createLabReport(input: {
  patientId: string
  doctorId?: string
  panelKey: string
  group: SampleGroup
  values: Record<string, string>
  /** a report that is not one of the hospital's formats */
  custom?: { title: string; rows: { testName: string; value: string; unit: string; referenceRange: string }[]; fileName?: string }
  impression?: string
  reportDate?: string
}): Promise<{ error?: string; labNo?: string; id?: string }> {
  const user = await getCurrentUser()
  if (!canAccess(user, "lab")) return { error: "Your account has no laboratory access" }
  const custom = input.panelKey === "custom" ? input.custom : undefined
  const panel = custom ? { key: "custom", title: custom.title.trim().slice(0, 120), rows: [] } : panelByKey(input.panelKey)
  if (!panel || !panel.title || !(input.group in GROUP_LABEL)) return { error: "Unknown report format" }

  // Ranges and flags are worked out here from the hospital's formats, not taken from the browser.
  const typed = (custom?.rows ?? []).slice(0, 60).flatMap((r) => {
    const testName = r.testName.trim()
    const value = r.value.trim()
    const ref = r.referenceRange.trim()
    return testName && value ? [{ testName, value, unit: r.unit.trim() || null, referenceRange: ref || null, flag: flagFor(value, ref) }] : []
  })
  const standard = (panelByKey(input.panelKey)?.rows ?? []).flatMap((row) => {
    const value = String(input.values[row.name] ?? "").trim()
    if (!value) return []
    const ref = refFor(row, input.group)
    return [{ testName: row.name, value, unit: row.unit ?? null, referenceRange: ref || null, flag: flagFor(value, ref) }]
  })
  const items = custom ? typed : standard
  if (items.length === 0 && !custom?.fileName) return { error: "Enter at least one result" }

  const referrer = input.doctorId
    ? await prisma.user.findFirst({ where: { id: input.doctorId, role: "DOCTOR", active: true }, select: { id: true } })
    : null

  const report = await prisma.$transaction(async (tx) => {
    const saved = await tx.clinicalReport.create({
      data: {
        patientId: input.patientId,
        doctorId: referrer?.id ?? (user.role === "DOCTOR" ? user.id : null),
        type: "LAB",
        title: panel.title,
        modality: panel.key,
        sampleGroup: input.group,
        labNo: await generateLabNumber(tx),
        impression: input.impression?.trim() || (custom?.fileName ? `Document attached: ${custom.fileName}` : null),
        status: "COMPLETED",
        reportDate: input.reportDate ? new Date(input.reportDate) : new Date(),
        labResults: { create: items },
      },
    })
    await queueForReview(tx, { reportId: saved.id, patientId: input.patientId, panelKey: panel.key, title: panel.title, byName: user.name, referrerId: referrer?.id })
    return saved
  })

  revalidatePath(`/patients/${input.patientId}`)
  revalidatePath("/lab")
  return { labNo: report.labNo ?? "", id: report.id }
}
