import "server-only"
import { revalidatePath } from "next/cache"
import { getLabUserOrNull } from "@/lib/lab/session"
import { isLabHead } from "@/lib/lab/workflow"

export type Result = { error?: string; id?: string }
export const DENIED = "Your account cannot do this"
export const HEAD_ONLY = "Only the lab head can do this"
export const clip = (s: unknown, n = 200) => String(s ?? "").trim().slice(0, n)
export const num = (v: unknown) => (v === "" || v == null ? NaN : Number(v))
export const refreshLab = () => revalidatePath("/lab", "layout")
export async function labActor(headOnly = false) {
  const user = await getLabUserOrNull()
  if (!user) return null
  if (headOnly && !isLabHead(user.role)) return null
  return user
}
