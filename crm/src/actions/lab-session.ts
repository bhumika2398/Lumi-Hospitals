"use server"

import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"
import { getCurrentUser, verifyPassword } from "@/lib/auth"
import { getLabUserOrNull, LAB_COOKIE } from "@/lib/lab/session"
import { WORKLIST_FILTERS } from "@/lib/lab/workflow"

export async function labSignIn(portal: "LAB_HEAD" | "LAB_TECHNICIAN", email: string, password: string): Promise<{ error?: string }> {
  await getCurrentUser()
  const user = await prisma.user.findUnique({ where: { email: String(email).trim().toLowerCase() } })
  if (!user || !user.active || user.role !== portal || !verifyPassword(String(password), user.passwordHash)) {
    return { error: "Invalid email or password for this portal" }
  }
  const expiresAt = new Date(Date.now() + 12 * 3_600_000)
  const session = await prisma.session.create({ data: { userId: user.id, expiresAt } })
  ;(await cookies()).set(LAB_COOKIE, session.id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", expires: expiresAt, path: "/" })
  return {}
}

export async function labSignOut() {
  const store = await cookies()
  const id = store.get(LAB_COOKIE)?.value
  if (id) await prisma.session.delete({ where: { id } }).catch(() => {})
  store.delete(LAB_COOKIE)
}

/** Who is signed into the lab, and the live counts shown in the left menu. */
export async function labMenuState() {
  const user = await getLabUserOrNull()
  if (!user) return null
  const tests = await prisma.labTest.findMany({
    select: { stage: true, department: true, receivedAt: true, signedAt: true, critical: true, sampleId: true, rerun: true, outsourced: true, preliminaryAt: true, submittedAt: true, assignedTo: true, orderId: true, order: { select: { emergency: true } } },
  })
  const rows = tests.map((t) => ({ ...t, emergency: t.order.emergency }))
  const counts: Record<string, number> = Object.fromEntries(WORKLIST_FILTERS.map((f) => [f.key, rows.filter((t) => f.match(t, rows, user.name)).length]))
  // the accession queues are counted in sample tubes, the same way the accession screen lists them
  const tubes = (...stages: string[]) => new Set(rows.filter((t) => stages.includes(t.stage)).map((t) => `${t.orderId}:${t.sampleId}`)).size
  counts.collection = tubes("BOOKED")
  counts.accession = tubes("BOOKED", "COLLECTED")
  counts.rejected = tubes("REJECTED")
  return { name: user.name, role: user.role as string, counts }
}
