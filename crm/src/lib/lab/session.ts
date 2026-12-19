import "server-only"
import { cache } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { getCurrentUserOrNull } from "@/lib/auth"

// Second sign-in for the Laboratory: a person signs into the CRM first, then into a lab portal.
export const LAB_COOKIE = "lumi_lab_session"

/** The signed-in lab head or technician, or null. Requires a CRM session too. */
export const getLabUserOrNull = cache(async () => {
  if (!(await getCurrentUserOrNull())) return null
  const id = (await cookies()).get(LAB_COOKIE)?.value
  if (!id) return null
  const session = await prisma.session.findUnique({ where: { id }, include: { user: true } })
  const user = session?.user
  if (!session || !user || session.expiresAt < new Date() || !user.active) return null
  return user.role === "LAB_HEAD" || user.role === "LAB_TECHNICIAN" ? user : null
})

/** For lab pages: the layout shows the sign-in screen, so a page just leaves if there is no lab user. */
export async function getLabUser() {
  const user = await getLabUserOrNull()
  if (!user) redirect("/lab")
  return user
}
