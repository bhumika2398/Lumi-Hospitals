"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireRole } from "@/lib/auth"

const rateSchema = z.object({
  category: z.enum(["LAB", "WARD", "CONSULTATION", "PROCEDURE"]),
  name: z.string().trim().min(1, "Name is required").max(150),
  price: z.coerce.number().min(0, "Price cannot be negative").max(10_000_000),
  note: z.string().trim().max(200).optional(),
})

/** Adds a rate, or updates the price and note when the name already exists in that category. */
export async function saveRate(input: unknown): Promise<{ error?: string }> {
  await requireRole("ADMIN", "BILLING")
  const parsed = rateSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const { category, name, price, note } = parsed.data
  await prisma.rateItem.upsert({
    where: { category_name: { category, name } },
    create: { category, name, price, note: note || null },
    update: { price, note: note || null, active: true },
  })
  revalidatePath("/rate-card")
  return {}
}

export async function deleteRate(id: string) {
  await requireRole("ADMIN", "BILLING")
  await prisma.rateItem.delete({ where: { id } })
  revalidatePath("/rate-card")
}

const memberSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  department: z.enum(["Doctors", "Nursing", "Reception", "Housekeeping", "Pharmacy"]),
  designation: z.string().trim().max(100).optional(),
  phone: z.string().trim().regex(/^\d{10}$/, "Enter a 10 digit phone number"),
})

export async function saveStaffMember(input: unknown): Promise<{ error?: string }> {
  await requireRole("ADMIN")
  const parsed = memberSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const { name, department, designation, phone } = parsed.data
  await prisma.staffMember.upsert({
    where: { name_department: { name, department } },
    create: { name, department, designation: designation || null, phone },
    update: { designation: designation || null, phone },
  })
  revalidatePath("/directory")
  return {}
}

export async function deleteStaffMember(id: string) {
  await requireRole("ADMIN")
  await prisma.staffMember.delete({ where: { id } })
  revalidatePath("/directory")
}
