import Link from "next/link"
import type { ReactNode } from "react"
import { prisma } from "@/lib/prisma"
import { Button } from "@/components/ui/button"
import { calculateAge, patientDisplayName } from "@/lib/format"
import { PatientAttachments } from "./attachments"
import { InstrumentField } from "./instrument-field"
import { ordinalStamp } from "./trend-data"

/** The right-hand strip of the result entry and report screens. */
export async function SidePanel({ testId }: { testId: string }) {
  const test = await prisma.labTest.findUnique({ where: { id: testId }, include: { order: { include: { patient: true } } } })
  if (!test) return null
  const { order } = test
  const p = order.patient
  const bill = order.billId ? await prisma.bill.findUnique({ where: { id: order.billId }, select: { billNumber: true } }) : null
  const age = calculateAge(p.dob)
  const rows: [string, ReactNode][] = [
    ["Patient ID", p.uhid],
    ["Sex", p.gender ? p.gender[0] + p.gender.slice(1).toLowerCase() : "-"],
    ["Age", age === null ? "-" : `${age} years`],
    ["Contact", p.phone || "-"],
    ["Order ID", order.orderNo],
    ["Accession Date", ordinalStamp(test.receivedAt)],
    ["Bill Date", ordinalStamp(order.createdAt)],
    ["Interfaced On", <InstrumentField key="i" testId={test.id} value={test.instrument ?? ""} />],
    ["Billed By", order.createdByName],
    ["Bill ID", bill ? <a key="b" className="hover:underline" href={`/api/pdf/bill/${order.billId}`} target="_blank" rel="noopener noreferrer">{bill.billNumber}</a> : "-"],
    ["Sample ID", test.sampleId],
    ["Organization", order.organisation],
    ["Referral Name", order.referrer],
  ]
  return (
    <aside className="space-y-2 rounded-lg border bg-card p-3 text-sm font-semibold text-foreground">
      <div>
        <Link href={`/lab/patient/${p.id}`} className="text-base font-bold hover:underline">{patientDisplayName(p)}</Link>
      </div>
      <div className="flex flex-wrap gap-2">
        <PatientAttachments patientId={p.id} />
        <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/lab/patient/${p.id}?tab=overview`}>Overview</Link>} />
      </div>
      {rows.map(([k, v]) => (
        <div key={k} className="break-words"><span className="block text-xs font-medium text-foreground/75">{k}</span>{v}</div>
      ))}
    </aside>
  )
}
