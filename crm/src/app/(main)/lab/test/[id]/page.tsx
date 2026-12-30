import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { isLabHead, STAGE_LABEL, type Stage } from "@/lib/lab/workflow"
import { defaultGroup, type SampleGroup } from "@/lib/lab/templates"
import { ResultEditor } from "@/components/lab/result-editor"
import { SidePanel } from "@/components/lab/report/side-panel"
import { dayRange, istDay } from "@/components/lab/report/trend-data"
import { calculateAge, patientDisplayName } from "@/lib/format"

const BAR: Record<string, string> = { PARTIAL: "bg-amber-500", COMPLETED: "bg-blue-500", SIGNED: "bg-green-600", DISPATCHED: "bg-green-800", REJECTED: "bg-red-600", CANCELLED: "bg-red-600" }

const istInput = (d: Date | null) => (d ? new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 16) : "")

export default async function LabTestPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getLabUser()
  const { id } = await params
  const test = await prisma.labTest.findUnique({
    where: { id },
    include: { order: { include: { patient: true } }, report: { include: { labResults: true } }, events: { orderBy: { at: "desc" } } },
  })
  if (!test) notFound()
  const { order, report } = test
  const p = order.patient
  const amendments = await prisma.labRecord.findMany({ where: { kind: "amendment", data: { path: ["testId"], equals: id } }, orderBy: { createdAt: "asc" } })
  const [siblings, doctors, notesRecord, signers] = await Promise.all([
    prisma.labTest.findMany({ where: { order: { patientId: p.id, createdAt: dayRange(istDay(order.createdAt)) } }, orderBy: { createdAt: "asc" } }),
    prisma.user.findMany({ where: { active: true, role: { in: ["DOCTOR", "LAB_HEAD", "LAB_TECHNICIAN"] } }, select: { name: true }, orderBy: { name: "asc" } }),
    prisma.labRecord.findFirst({ where: { kind: "result-notes", data: { path: ["testId"], equals: id } } }),
    prisma.user.findMany({ where: { active: true, role: "LAB_HEAD" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ])
  const signed = test.stage === "SIGNED" || test.stage === "DISPATCHED"
  const open = ["ACCESSIONED", "PARTIAL", "COMPLETED", "SIGNED", "DISPATCHED"].includes(test.stage)
  const age = calculateAge(p.dob)
  const phone = p.phone.replace(/\D/g, "")
  const message = encodeURIComponent(`Dear ${patientDisplayName(p)}, your ${test.name} report (${test.sampleId}) from Lumi Hospital is ready.`)
  const version = test.events[0]?.at.getTime() ?? 0

  return (
    <div className="grid gap-3 lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_14rem]">
      <aside className="space-y-2 self-start rounded-lg border bg-card p-2">
        <div className="flex items-center justify-between text-sm">
          <Link href={`/lab/patient/${p.id}`} className="flex items-center gap-1 font-medium"><ChevronLeft className="h-4 w-4" />Back</Link>
          <span className="font-semibold text-destructive">Critical({siblings.filter((t) => t.critical).length})</span>
        </div>
        <Link href={`/lab/order/${test.orderId}`} className="block rounded-md border border-primary p-2 text-center text-xs font-bold text-primary hover:bg-muted">Enter all tests on one screen</Link>
        {siblings.map((t) => (
          <Link key={t.id} href={`/lab/test/${t.id}`} className={`block rounded-md border p-2 text-xs ${t.id === id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
            <span className="block">{patientDisplayName(p).toUpperCase()} ({p.gender ? p.gender[0] : "-"} - {age === null ? "-" : `${age} years`})</span>
            <span className="block font-semibold">{t.name}</span>
            <span className="flex items-center justify-between gap-2">
              <span className={`h-1.5 w-8 rounded-full ${BAR[t.stage] ?? "bg-slate-400"}`} title={STAGE_LABEL[t.stage as Stage]} />
              <span className="font-mono">{t.sampleId}</span>
            </span>
          </Link>
        ))}
      </aside>

      <ResultEditor
        key={`${id}-${test.stage}-${version}`}
        meta={{
          id,
          stage: test.stage,
          critical: test.critical,
          outsourced: test.outsourced,
          hasReport: !!test.reportId,
          printed: !!test.printedAt,
          whatsapp: phone ? `https://wa.me/${phone.length === 10 ? "91" : ""}${phone}?text=${message}` : "",
          events: test.events.map((e) => ({ id: e.id, at: e.at.toISOString(), byName: e.byName, action: e.action, detail: e.detail })),
        }}
        testName={test.name}
        status={STAGE_LABEL[test.stage as Stage]}
        panelKey={test.panelKey}
        group={(report?.sampleGroup as SampleGroup) ?? defaultGroup(p.gender, age, p.dob)}
        who={{ ageDays: p.dob ? Math.floor((Date.now() - p.dob.getTime()) / 86_400_000) : null, sex: p.gender }}
        saved={report?.labResults.map((r) => ({ testName: r.testName, value: r.value, unit: r.unit ?? "", referenceRange: r.referenceRange ?? "", highlight: r.highlight })) ?? []}
        notes={(notesRecord?.data as { notes?: Record<string, string> } | undefined)?.notes ?? {}}
        findings={report?.findings ?? ""}
        times={{ collectedAt: istInput(test.collectedAt), receivedAt: istInput(test.receivedAt), completedAt: istInput(test.completedAt) }}
        impression={report?.impression ?? ""}
        signed={signed}
        open={open}
        canSign
        signers={signers}
        signer={isLabHead(user.role) ? user.id : (signers[0]?.id ?? "")}
        doctors={[...new Set([...doctors.map((d) => d.name), ...(test.assignedTo ? [test.assignedTo] : [])])]}
        assignedTo={test.assignedTo ?? ""}
        preliminary={!!test.preliminaryAt}
        analyser={!!test.instrument}
        version={version}
        amendments={amendments.map((a) => ({ at: a.createdAt.toISOString(), by: a.createdBy, ...(a.data as { reason: string; changes: { name: string; from: string; to: string }[] }) }))}
        submitted={test.stage === "DISPATCHED"}
      />

      <div className="self-start lg:col-start-2 xl:col-start-auto"><SidePanel testId={id} /></div>
    </div>
  )
}
