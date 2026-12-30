import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { isLabHead, STAGE_LABEL, type Stage } from "@/lib/lab/workflow"
import { defaultGroup, type SampleGroup } from "@/lib/lab/templates"
import { OrderEntry } from "@/components/lab/order-entry"
import { calculateAge, patientDisplayName } from "@/lib/format"

export default async function LabOrderEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getLabUser()
  const { id } = await params
  const order = await prisma.labOrder.findUnique({
    where: { id },
    include: { patient: true, tests: { where: { stage: { not: "CANCELLED" } }, orderBy: [{ department: "asc" }, { createdAt: "asc" }], include: { report: { include: { labResults: true } } } } },
  })
  if (!order) notFound()
  const p = order.patient
  const age = calculateAge(p.dob)
  const signers = await prisma.user.findMany({ where: { active: true, role: "LAB_HEAD" }, select: { id: true, name: true }, orderBy: { name: "asc" } })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border bg-card p-3">
        <Link href="/lab/accession?tab=accessed" className="flex items-center gap-1 text-sm font-medium"><ChevronLeft className="h-4 w-4" />Back</Link>
        <h1 className="text-lg font-semibold">{patientDisplayName(p)}</h1>
        <span className="text-sm">{p.uhid} · {p.gender ? p.gender[0] + p.gender.slice(1).toLowerCase() : "-"} · {age === null ? "-" : `${age} years`}</span>
        <span className="text-sm">{order.orderNo} · {order.consultingDoctor || order.referrer}</span>
        <span className="ml-auto text-sm font-semibold">{order.tests.length} test(s)</span>
      </div>
      <OrderEntry
        key={order.tests.map((t) => `${t.stage}${t.completedAt?.getTime() ?? ""}`).join()}
        tests={order.tests.map((t) => ({
          id: t.id,
          name: t.name,
          panelKey: t.panelKey,
          stage: t.stage,
          status: STAGE_LABEL[t.stage as Stage],
          sampleType: t.sampleType,
          group: (t.report?.sampleGroup as SampleGroup) ?? defaultGroup(p.gender, age, p.dob),
          who: { ageDays: p.dob ? Math.floor((Date.now() - p.dob.getTime()) / 86_400_000) : null, sex: p.gender },
          values: Object.fromEntries(t.report?.labResults.map((r) => [r.testName, r.value]) ?? []),
          marks: Object.fromEntries(t.report?.labResults.map((r) => [r.testName, r.highlight]) ?? []),
          findings: t.report?.findings ?? "",
          impression: t.report?.impression ?? "",
        }))}
        signers={signers}
        signer={isLabHead(user.role) ? user.id : (signers[0]?.id ?? "")}
        head
      />
    </div>
  )
}
