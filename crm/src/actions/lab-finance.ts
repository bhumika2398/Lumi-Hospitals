"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import type { Prisma } from "@/generated/prisma/client"
import { getLabUserOrNull } from "@/lib/lab/session"
import { isLabHead } from "@/lib/lab/workflow"
import { nextCounter } from "@/lib/lab/queue"
import { generateReceiptNumber } from "@/lib/sequence"
import { logAudit } from "@/lib/audit"

export type PayMethod = "CASH" | "CARD" | "UPI" | "NET_BANKING"
const METHODS: PayMethod[] = ["CASH", "CARD", "UPI", "NET_BANKING"]
const HEAD_ONLY = "Only the lab head can do this"

async function head() {
  const user = await getLabUserOrNull()
  return user && isLabHead(user.role) ? user : null
}
type Head = NonNullable<Awaited<ReturnType<typeof head>>>

const istDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
const clip = (s: unknown) => String(s ?? "").trim().slice(0, 100)

/** Records a payment against a lab bill and moves its balance. */
async function pay(tx: Prisma.TransactionClient, billId: string, amount: number, method: PayMethod, reference: string, user: Head) {
  const bill = await tx.bill.findUnique({ where: { id: billId } })
  if (!bill || bill.status === "CANCELLED" || bill.status === "REFUNDED") throw new Error("This bill cannot take a payment")
  const due = Number(bill.balanceDue)
  if (!(amount > 0) || amount > due + 0.001) throw new Error("Enter an amount up to the due amount")
  const paid = Math.round((Number(bill.amountPaid) + amount) * 100) / 100
  const left = Math.round((due - amount) * 100) / 100
  // the balance in the condition stops two counters collecting the same money
  const moved = await tx.bill.updateMany({ where: { id: billId, balanceDue: bill.balanceDue }, data: { amountPaid: paid, balanceDue: left, status: left <= 0 ? "PAID" : "PARTIALLY_PAID" } })
  if (!moved.count) throw new Error("The bill just changed. Try again")
  const cashSession = method === "CASH" ? await tx.cashSession.findFirst({ where: { status: "OPEN" }, orderBy: { openedAt: "desc" } }) : null
  return tx.payment.create({
    data: { receiptNumber: await generateReceiptNumber(tx), patientId: bill.patientId, billId, amount, method, referenceNumber: reference || null, receivedById: user.id, cashSessionId: cashSession?.id ?? null },
  })
}

export async function collectDue(billId: string, amount: number, method: PayMethod, reference?: string): Promise<{ error?: string }> {
  const user = await head()
  if (!user) return { error: HEAD_ONLY }
  if (!METHODS.includes(method)) return { error: "Choose a payment mode" }
  if (!(await prisma.labOrder.findUnique({ where: { billId: String(billId) }, select: { id: true } }))) return { error: "Not a laboratory bill" }
  try {
    const payment = await prisma.$transaction((tx) => pay(tx, String(billId), Math.round(Number(amount) * 100) / 100, method, clip(reference), user))
    await logAudit({ action: "PAYMENT_RECORDED", entityType: "Payment", entityId: payment.id, metadata: { source: "laboratory", amount: Number(payment.amount) }, userId: user.id, userName: user.name, userRole: user.role })
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not record the payment" }
  }
  revalidatePath("/lab", "layout")
  return {}
}

/** One invoice for all of an organisation's not-yet-invoiced orders in the period. */
export async function generateInvoice(organisation: string, from: string, to: string): Promise<{ error?: string; id?: string }> {
  const user = await head()
  if (!user) return { error: HEAD_ONLY }
  const day = /^\d{4}-\d{2}-\d{2}$/
  if (!day.test(from) || !day.test(to) || from > to) return { error: "Choose a valid period" }
  try {
    const id = await prisma.$transaction(
      async (tx) => {
        const invoices = await tx.labRecord.findMany({ where: { kind: "invoices" } })
        const billed = new Set(invoices.flatMap((r) => (r.data as { orderIds?: string[] }).orderIds ?? []))
        const orders = (
          await tx.labOrder.findMany({
            where: { organisation: String(organisation), billId: { not: null }, createdAt: { gte: new Date(`${from}T00:00:00+05:30`), lte: new Date(`${to}T23:59:59.999+05:30`) } },
            include: { patient: true, tests: true },
            orderBy: { createdAt: "asc" },
          })
        ).filter((o) => !billed.has(o.id))
        const bills = new Map((await tx.bill.findMany({ where: { id: { in: orders.map((o) => o.billId!) }, status: { notIn: ["CANCELLED", "REFUNDED"] } } })).map((b) => [b.id, b]))
        const lines = orders.flatMap((o) => {
          const b = bills.get(o.billId!)
          if (!b) return []
          return [
            {
              orderId: o.id,
              date: istDay(o.createdAt),
              orderNo: o.orderNo,
              billNo: b.billNumber,
              uhid: o.patient.uhid,
              patient: [o.patient.firstName, o.patient.lastName].filter(Boolean).join(" "),
              tests: o.tests.filter((t) => t.stage !== "CANCELLED").map((t) => t.name).join(", "),
              net: Number(b.netAmount),
              received: Number(b.amountPaid),
              due: Number(b.balanceDue),
            },
          ]
        })
        if (!lines.length) throw new Error("No unbilled orders for this organisation in the period")
        const total = (k: "net" | "received" | "due") => Math.round(lines.reduce((s, l) => s + l[k], 0) * 100) / 100
        const year = new Date().getFullYear()
        const record = await tx.labRecord.create({
          data: {
            kind: "invoices",
            createdBy: user.name,
            data: {
              invoiceNo: `ORG-${year}-${String(await nextCounter(tx, `ORGINVOICE-${year}`)).padStart(5, "0")}`,
              organisation: String(organisation),
              date: istDay(new Date()),
              from,
              to,
              orderIds: lines.map((l) => l.orderId),
              lines,
              net: total("net"),
              received: total("received"),
              amount: total("due"),
              status: total("due") > 0 ? "Unpaid" : "Paid",
              paidOn: "",
              method: "",
              reference: "",
            },
          },
        })
        return record.id
      },
      { isolationLevel: "Serializable" },
    )
    revalidatePath("/lab", "layout")
    return { id }
  } catch (e) {
    return { error: e instanceof Error && e.message.startsWith("No unbilled") ? e.message : "Could not generate the invoice. Try again" }
  }
}

export async function markInvoicePaid(id: string, method: PayMethod, reference?: string): Promise<{ error?: string }> {
  const user = await head()
  if (!user) return { error: HEAD_ONLY }
  if (!METHODS.includes(method)) return { error: "Choose a payment mode" }
  const record = await prisma.labRecord.findFirst({ where: { id: String(id), kind: "invoices" } })
  const data = record?.data as { status?: string; orderIds?: string[] } | undefined
  if (!record || !data) return { error: "Invoice not found" }
  if (data.status === "Paid") return { error: "Already paid" }
  try {
    await prisma.$transaction(
      async (tx) => {
        const orders = await tx.labOrder.findMany({ where: { id: { in: data.orderIds ?? [] }, billId: { not: null } }, select: { billId: true } })
        const bills = await tx.bill.findMany({ where: { id: { in: orders.map((o) => o.billId!) }, balanceDue: { gt: 0 }, status: { notIn: ["CANCELLED", "REFUNDED"] } } })
        for (const b of bills) await pay(tx, b.id, Number(b.balanceDue), method, clip(reference), user)
        await tx.labRecord.update({ where: { id: record.id }, data: { data: { ...(record.data as Prisma.JsonObject), status: "Paid", paidOn: istDay(new Date()), method, reference: clip(reference) } } })
      },
      { isolationLevel: "Serializable", timeout: 30000 },
    )
  } catch {
    return { error: "Could not mark the invoice paid. Try again" }
  }
  revalidatePath("/lab", "layout")
  return {}
}

export async function deleteInvoice(id: string): Promise<{ error?: string }> {
  if (!(await head())) return { error: HEAD_ONLY }
  const record = await prisma.labRecord.findFirst({ where: { id: String(id), kind: "invoices" } })
  if (!record) return { error: "Invoice not found" }
  if ((record.data as { status?: string }).status === "Paid") return { error: "A paid invoice cannot be deleted" }
  await prisma.labRecord.delete({ where: { id: record.id } })
  revalidatePath("/lab", "layout")
  return {}
}
