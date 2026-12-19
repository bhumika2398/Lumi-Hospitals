"use server"

import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { verifyPassword, createSession, destroySession, getCurrentUser, hashPassword } from "@/lib/auth"
import { isLabRole } from "@/lib/permissions"
import { logAudit } from "@/lib/audit"
import { loginSchema, type LoginInput } from "@/lib/validations/auth"

// Returns errors instead of throwing: production builds replace thrown messages with "React error #441".
export async function login(input: LoginInput): Promise<{ error?: string; home?: string }> {
  const parsed = loginSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const data = parsed.data

  const user = await prisma.user.findUnique({ where: { email: data.email.toLowerCase() } })
  // Constant-shape failure: don't reveal whether the email exists.
  if (!user || !user.active || !verifyPassword(data.password, user.passwordHash)) {
    return { error: "Invalid email or password" }
  }

  await createSession(user.id)
  return { home: isLabRole(user.role) ? "/lab" : "/dashboard" }
}

export async function changePassword(current: string, next: string): Promise<{ error?: string }> {
  const user = await getCurrentUser()
  if (!verifyPassword(String(current), user.passwordHash)) return { error: "Current password is wrong" }
  if (typeof next !== "string" || next.length < 8 || next.length > 100) return { error: "New password must be at least 8 characters" }
  if (next === current) return { error: "Choose a password different from the current one" }
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(next) } })
  // sign out every other device, then keep this one signed in
  await prisma.session.deleteMany({ where: { userId: user.id } })
  await createSession(user.id)
  await logAudit({ action: "PERMISSION_OVERRIDE", entityType: "User", entityId: user.id, metadata: { event: "OWN_PASSWORD_CHANGED" }, userId: user.id, userName: user.name, userRole: user.role })
  return {}
}

export async function logout() {
  await destroySession()
  redirect("/login")
}
