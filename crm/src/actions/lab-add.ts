"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { getLabUserOrNull } from "@/lib/lab/session"

/** Add a bookable test (with its price) to the laboratory's test list. Lab head only, since it sets money. */
export async function addLabTest(name: string, price: number): Promise<{ error?: string }> {
  const user = await getLabUserOrNull()
  if (user?.role !== "LAB_HEAD") return { error: "Only the lab head can add a test and its price" }
  const title = String(name).trim()
  if (!title || title.length > 120) return { error: "Enter the test name" }
  if (!Number.isFinite(price) || price < 0 || price > 1_000_000) return { error: "Enter a valid price" }
  await prisma.rateItem.upsert({ where: { category_name: { category: "LAB", name: title } }, create: { category: "LAB", name: title, price }, update: { price, active: true } })
  revalidatePath("/lab", "layout")
  return {}
}
