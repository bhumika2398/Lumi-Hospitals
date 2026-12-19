import "server-only"
import { prisma } from "@/lib/prisma"
import type { Prisma } from "@/generated/prisma/client"
import { tatMinutesLeft, WORKLIST_FILTERS } from "@/lib/lab/workflow"
import { calculateAge, patientDisplayName } from "@/lib/format"
import { istDay, type OpRow } from "@/components/lab/operations/shared"

const iso = (d: Date | null) => d?.toISOString() ?? null

/** Lab tests (newest first) with their order, patient and the worklists they belong to. */
export async function loadRows(me: string, where: Prisma.LabTestWhereInput = {}): Promise<OpRow[]> {
  const tests = await prisma.labTest.findMany({ where, include: { order: { include: { patient: true } } }, orderBy: { createdAt: "desc" }, take: 3000 })
  const billIds = tests.flatMap((t) => (t.order.billId ? [t.order.billId] : []))
  const bills = await prisma.bill.findMany({ where: { id: { in: billIds } }, select: { id: true, balanceDue: true } })
  const due = new Map(bills.map((b) => [b.id, Number(b.balanceDue)]))
  const all = tests.map((t) => ({ ...t, emergency: t.order.emergency }))

  return all.map((t) => {
    const o = t.order
    const p = o.patient
    const age = calculateAge(p.dob)
    return {
      id: t.id,
      orderId: t.orderId,
      orderNo: o.orderNo,
      patientId: o.patientId,
      uhid: p.uhid,
      name: [o.designation, patientDisplayName(p)].filter(Boolean).join(" "),
      age: age === null ? "-" : `${age} years`,
      gender: p.gender?.[0] ?? "-",
      phone: p.phone,
      dob: p.dob ? istDay(p.dob) : "",
      mrn: o.mrn ?? "",
      nationalId: o.nationalId ?? "",
      sampleId: t.sampleId,
      sampleType: t.sampleType,
      test: t.name,
      department: t.department,
      stage: t.stage,
      organisation: o.organisation,
      referrer: o.referrer,
      patientType: o.patientType,
      branch: o.branch,
      createdByName: o.createdByName,
      billId: o.billId,
      due: o.billId ? (due.get(o.billId) ?? 0) : 0,
      emergency: o.emergency,
      critical: t.critical,
      rerun: t.rerun,
      outsourced: t.outsourced,
      instrument: t.instrument ?? "",
      assignedTo: t.assignedTo ?? "",
      rejectReason: t.rejectReason ?? "",
      createdAt: o.createdAt.toISOString(),
      collectedAt: iso(t.collectedAt),
      receivedAt: iso(t.receivedAt),
      completedAt: iso(t.completedAt),
      signedAt: iso(t.signedAt),
      dispatchedAt: iso(t.dispatchedAt),
      printedAt: iso(t.printedAt),
      tatLeft: tatMinutesLeft(t),
      canSubmit: !!t.reportId && (t.stage === "SIGNED" || ((t.stage === "PARTIAL" || t.stage === "COMPLETED") && !t.submittedAt)),
      lists: WORKLIST_FILTERS.filter((f) => f.match(t, all, me)).map((f) => f.key),
    }
  })
}
