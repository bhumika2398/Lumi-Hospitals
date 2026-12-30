"use server"

import { prisma } from "@/lib/prisma"
import { clip, DENIED, labActor, refreshLab, type Result } from "@/lib/lab/guard"

export interface CriticalCallInput {
  alertId: string
  informedBy: string
  informedTo: string
  role?: string
  phone?: string
  /** India time, "YYYY-MM-DDTHH:mm" */
  at: string
  readBack: boolean
  notes?: string
}

/** The critical value was phoned through: who informed whom, when, and whether it was read back. */
export async function logCriticalCall(input: CriticalCallInput): Promise<Result> {
  const user = await labActor()
  if (!user) return { error: DENIED }
  const informedBy = clip(input.informedBy, 80)
  const informedTo = clip(input.informedTo, 80)
  if (!informedBy) return { error: "Enter who informed" }
  if (!informedTo) return { error: "Enter who was informed" }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.at ?? "")) return { error: "Enter the date and time of the call" }
  const at = new Date(`${input.at}:00+05:30`)
  if (Number.isNaN(at.getTime()) || at.getTime() > Date.now() + 5 * 60_000) return { error: "Enter a valid call time" }
  const alert = await prisma.criticalAlert.findUnique({ where: { id: String(input.alertId) } })
  if (!alert) return { error: "Critical value not found" }
  const role = clip(input.role, 60)
  const phone = clip(input.phone, 20)
  const notes = clip(input.notes, 500)
  await prisma.$transaction([
    prisma.criticalAlert.update({
      where: { id: alert.id },
      data: { informedBy, informedTo, informedRole: role || null, phone: phone || null, calledAt: at, readBack: !!input.readBack, notes: notes || null, loggedBy: user.name },
    }),
    prisma.labEvent.create({
      data: {
        testId: alert.testId,
        action: "Critical callout",
        detail: [`${alert.analyte} ${alert.value}`, `Informed by ${informedBy} to ${informedTo}${role ? ` (${role})` : ""}`, `Read-back: ${input.readBack ? "Yes" : "No"}`, notes && `Notes: ${notes}`].filter(Boolean).join(" · "),
        byName: user.name,
        at,
      },
    }),
  ])
  refreshLab()
  return {}
}
