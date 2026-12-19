import "server-only"
import { prisma } from "@/lib/prisma"
import type { Prisma } from "@/generated/prisma/client"
import { panelByKey } from "@/lib/lab/templates"
import { sampleTypeFor } from "@/lib/lab/workflow"

export async function nextCounter(tx: Prisma.TransactionClient, key: string) {
  const c = await tx.counter.upsert({ where: { key }, create: { key, value: 1 }, update: { value: { increment: 1 } } })
  return c.value
}

/** 26120001: year, month and a running number. One per sample type in an order. */
export async function nextSampleId(tx: Prisma.TransactionClient) {
  const now = new Date()
  const prefix = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, "0")}`
  return prefix + String(await nextCounter(tx, `SAMPLE-${prefix}`)).padStart(4, "0")
}

export async function nextOrderNo(tx: Prisma.TransactionClient) {
  const year = new Date().getFullYear()
  return `LAB-${year}-${String(await nextCounter(tx, `LABORDER-${year}`)).padStart(6, "0")}`
}

/** A report typed straight into "Add lab report" still has to be reviewed and signed before it goes out. */
export async function queueForReview(tx: Prisma.TransactionClient, r: { reportId: string; patientId: string; panelKey: string; title: string; byName: string; referrerId?: string }) {
  const panel = panelByKey(r.panelKey)
  const referrer = r.referrerId ? await prisma.user.findUnique({ where: { id: r.referrerId }, select: { name: true } }) : null
  const now = new Date()
  await tx.labOrder.create({
    data: {
      orderNo: await nextOrderNo(tx),
      patientId: r.patientId,
      referrer: referrer?.name ?? "SELF",
      createdByName: r.byName,
      sampleCollectAt: now,
      tests: {
        create: {
          reportId: r.reportId,
          panelKey: r.panelKey,
          name: r.title,
          department: panel?.department ?? "OTHER",
          sampleType: sampleTypeFor(panel),
          sampleId: await nextSampleId(tx),
          stage: "COMPLETED",
          collectedAt: now,
          receivedAt: now,
          completedAt: now,
          reportedBy: r.byName,
          events: { create: { action: "Report entered", byName: r.byName } },
        },
      },
    },
  })
}
