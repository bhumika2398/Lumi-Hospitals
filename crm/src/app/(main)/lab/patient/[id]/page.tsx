import Link from "next/link"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { isLabHead, STAGE_LABEL, tatMinutesLeft, type Stage } from "@/lib/lab/workflow"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { TrendsGrid } from "@/components/lab/trends"
import { loadTrends } from "@/components/lab/report/data"
import { dayRange, flaggedRows, istDay, ordinalDate, ordinalStamp, trendData } from "@/components/lab/report/trend-data"
import { OrderQueue } from "@/components/lab/report/order-queue"
import { DayPatientList, type DayPatient } from "@/components/lab/report/patient-list"
import { EditPatient, PatientToolbar, TrendsMenu } from "@/components/lab/report/patient-actions"
import { PatientHeader } from "@/components/lab/report/patient-header"
import { PatientAttachments } from "@/components/lab/report/attachments"
import { PendingTable, type PendingRow } from "@/components/lab/report/pending-table"
import { calculateAge, patientDisplayName } from "@/lib/format"
import { ageText } from "@/lib/pdf/lab-report"

const TABS = [["pending", "Pending Reports"], ["history", "History"], ["overview", "Overview"], ["trends", "Trends"]] as const
const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
const signedStage = (s: string) => s === "SIGNED" || s === "DISPATCHED"

export default async function LabPatientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; date?: string }> }) {
  const user = await getLabUser()
  const { id } = await params
  const q = await searchParams
  const tab = TABS.some(([k]) => k === q.tab) ? q.tab! : "pending"
  const data = await loadTrends(id)
  if (!data) notFound()
  const { patient, draws, icu, about } = data
  const orders = patient.labOrders
  const day = q.date && /^\d{4}-\d{2}-\d{2}$/.test(q.date) && !Number.isNaN(+new Date(q.date)) ? q.date : istDay(orders[0]?.createdAt ?? new Date())

  const [dayOrders, bills, events, signers] = await Promise.all([
    prisma.labOrder.findMany({ where: { createdAt: dayRange(day) }, include: { patient: true, tests: true }, orderBy: { createdAt: "asc" } }),
    prisma.bill.findMany({ where: { id: { in: orders.flatMap((o) => (o.billId ? [o.billId] : [])) } }, orderBy: { issuedAt: "desc" } }),
    prisma.labEvent.findMany({ where: { test: { order: { patientId: id } } }, include: { test: { select: { name: true } } }, orderBy: { at: "desc" }, take: 300 }),
    prisma.user.findMany({ where: { active: true, role: "LAB_HEAD" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ])
  const billNos = await prisma.bill.findMany({ where: { id: { in: dayOrders.flatMap((o) => (o.billId ? [o.billId] : [])) } }, select: { id: true, billNumber: true } })

  const list = new Map<string, DayPatient>()
  for (const o of dayOrders) {
    const p = o.patient
    const row = list.get(p.id) ?? {
      id: p.id,
      name: patientDisplayName(p),
      meta: `${calculateAge(p.dob) === null ? "-" : ageText(p.dob)} - ${p.gender ? p.gender[0] : "-"}`,
      pending: 0,
      completed: 0,
      signed: 0,
      search: `${patientDisplayName(p)} ${p.uhid} ${p.phone}`.toLowerCase(),
    }
    row.search += ` ${o.orderNo} ${billNos.find((b) => b.id === o.billId)?.billNumber ?? ""} ${o.tests.map((t) => t.sampleId).join(" ")}`.toLowerCase()
    for (const t of o.tests) {
      if (signedStage(t.stage)) row.signed++
      else if (t.stage === "COMPLETED") row.completed++
      else if (t.stage !== "CANCELLED" && t.stage !== "REJECTED") row.pending++
    }
    list.set(p.id, row)
  }

  const tests = orders.flatMap((o) => o.tests.map((t) => ({ ...t, order: o })))
  const active = tests.filter((t) => !["DISPATCHED", "CANCELLED"].includes(t.stage)).sort((a, b) => +b.createdAt - +a.createdAt)
  const pendingRows: PendingRow[] = active.map((t) => {
    const bill = bills.find((b) => b.id === t.order.billId)
    const left = tatMinutesLeft({ ...t, emergency: t.order.emergency })
    return {
      id: t.id,
      billId: t.order.billId,
      billNo: bill?.billNumber ?? t.order.orderNo,
      test: t.name,
      status: STAGE_LABEL[t.stage as Stage],
      day: ordinalDate(t.receivedAt ?? t.createdAt),
      accession: ordinalStamp(t.receivedAt),
      due: Number(bill?.balanceDue ?? 0) > 0,
      tat: left === null ? "" : `${left < 0 ? "TAT Exceeded" : "TAT Remaining"} ${Math.floor(Math.abs(left) / 60)} h ${Math.abs(left) % 60} m`,
      late: (left ?? 0) < 0,
      reviews: events.filter((e) => e.testId === t.id && e.action === "Reviewed and signed").length,
      canSubmit: t.stage === "SIGNED" && !!t.reportId,
      submitted: !!t.submittedAt && !signedStage(t.stage),
      hasReport: !!t.reportId,
      critical: t.critical,
    }
  })

  const latest = orders[0]
  const address = [patient.addressLine1, patient.addressLine2, patient.city, patient.postalCode].filter(Boolean).join(", ")
  const medical = latest?.medicalHistory
  const medicalText = Array.isArray(medical)
    ? medical.map(String).join(", ")
    : medical && typeof medical === "object"
      ? Object.entries(medical).filter(([, v]) => v).map(([k, v]) => (v === true ? k : `${k}: ${String(v)}`)).join(", ")
      : String(medical ?? "")
  const history = [medicalText, latest?.comment].filter(Boolean).join(" · ")
  const flagged = flaggedRows(trendData(draws).rows)
  const loose = patient.clinicalReports.filter((r) => !r.labTest)
  const total = bills.reduce((s, b) => s + Number(b.netAmount), 0)
  const due = bills.reduce((s, b) => s + Number(b.balanceDue), 0)
  const stats: [string, string | number][] = [["Visits", orders.length], ["Tests", tests.length], ["Pending", active.length], ["Flagged parameters", flagged.length], ["Billed", rupees(total)], ["Due", rupees(due)]]

  return (
    <div className="grid gap-3 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="min-w-0 space-y-3">
        <DayPatientList patients={[...list.values()]} activeId={id} day={day} label={ordinalDate(`${day}T12:00:00+05:30`)} tab={tab} />
        <OrderQueue orders={orders} />
      </div>
      <div className="min-w-0 space-y-3">
        <p className="text-sm font-medium"><Link href="/lab/worklist?status=all" className="hover:underline">Waiting List</Link> / <span className="text-foreground uppercase">{patientDisplayName(patient)}</span></p>
        <PatientHeader
          name={`${patientDisplayName(patient).toUpperCase()}${patient.gender ? ` (${patient.gender[0]})` : ""}`}
          actions={
            <>
              <Button size="sm" nativeButton={false} render={<Link href={`/lab/patient/${id}?tab=overview&date=${day}`}>Overview</Link>} />
              <TrendsMenu patientId={id} />
              <EditPatient details={{ patientId: id, orderId: latest?.id, phone: patient.phone, email: patient.email ?? "", address: patient.addressLine1 ?? "", history: latest?.comment ?? "", referrer: latest?.referrer ?? "SELF", organisation: latest?.organisation ?? "In-house Lab" }} />
            </>
          }
          fields={[
            ["Patient ID", `#${patient.uhid}${latest ? ` (Ref: ${latest.orderNo})` : ""}`],
            ["DOB/Age", patient.dob ? `${ordinalDate(patient.dob)} · ${ageText(patient.dob)}` : "-"],
            ["Organization", latest?.organisation ?? "-"],
            ["Referral", latest?.referrer ?? "-"],
            ["Contact/Email", `${patient.phone || "-"} / ${patient.email ?? "-"}`],
            ["Address", address || "-"],
            ["Clinical History", history || "-"],
            ["Patient Attachments", <PatientAttachments key="attachments" patientId={id} />],
          ]}
        />
        <PatientToolbar
          patientId={id}
          signers={signers}
          signer={isLabHead(user.role) ? user.id : (signers[0]?.id ?? "")}
          bills={bills.map((b) => ({ id: b.id, label: `${b.billNumber} · ${rupees(Number(b.netAmount))} · ${Number(b.balanceDue) > 0 ? `Due ${rupees(Number(b.balanceDue))}` : "Paid"}` }))}
          events={events.map((e) => ({ id: e.id, at: e.at.toISOString(), byName: e.byName, action: e.action, detail: e.detail, test: e.test.name }))}
          submitIds={pendingRows.filter((r) => r.canSubmit).map((r) => r.id)}
          signIds={active.filter((t) => (t.stage === "COMPLETED" || t.stage === "PARTIAL") && t.reportId).map((t) => t.id)}
          signItems={active.filter((t) => (t.stage === "COMPLETED" || t.stage === "PARTIAL") && t.reportId).map((t) => ({ id: t.id, name: t.name }))}
          reviewIds={active.filter((t) => t.stage === "COMPLETED").map((t) => t.id)}
          viewIds={tests.filter((t) => t.reportId && (t.stage === "SIGNED" || t.stage === "DISPATCHED")).map((t) => t.id)}
        />

        <div className="flex flex-wrap gap-4 border-b">
          {TABS.map(([key, label]) => (
            <Link key={key} href={`/lab/patient/${id}?tab=${key}&date=${day}`} className={`border-b-2 pb-1 text-sm font-medium ${tab === key ? "border-primary text-primary" : "border-transparent text-foreground"}`}>{label}</Link>
          ))}
        </div>

        {tab === "pending" && <PendingTable rows={pendingRows} />}
        {tab === "trends" && <TrendsGrid patientId={id} draws={draws} windows={icu} about={about} />}

        {tab === "history" && (
          <>
            {orders.length === 0 && loose.length === 0 && <p className="text-sm font-medium text-foreground/80">No previous lab history.</p>}
            {orders.map((o) => (
              <Card key={o.id}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">{ordinalStamp(o.createdAt)} · {o.orderNo} · {o.patientType} · {o.referrer}</CardTitle>
                  {o.billId && <Button size="sm" variant="outline" nativeButton={false} render={<a href={`/api/pdf/bill/${o.billId}`} target="_blank" rel="noopener noreferrer">Invoice</a>} />}
                </CardHeader>
                <CardContent className="divide-y">
                  {o.tests.map((t) => (
                    <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span>{t.name}<span className="block text-xs font-medium text-foreground/80">Sample {t.sampleId} · {t.sampleType}</span></span>
                      <span className="flex items-center gap-2">
                        <Badge variant="secondary">{STAGE_LABEL[t.stage as Stage]}</Badge>
                        <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/lab/test/${t.id}`}>Open</Link>} />
                        {t.reportId && <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/lab/report/${t.id}`}>View Report</Link>} />}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
            {loose.length > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-base">Earlier reports</CardTitle></CardHeader>
                <CardContent className="divide-y">
                  {loose.map((r) => (
                    <p key={r.id} className="py-2 text-sm"><a className="hover:underline" href={`/api/pdf/report/${r.id}`} target="_blank" rel="noopener noreferrer">{r.title} · {ordinalDate(r.reportDate)}</a></p>
                  ))}
                </CardContent>
              </Card>
            )}
          </>
        )}

        {tab === "overview" && (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
              {stats.map(([k, v]) => (
                <Card key={k}><CardContent><p className="text-xl font-semibold">{v}</p><p className="text-xs font-medium text-foreground/80">{k}</p></CardContent></Card>
              ))}
            </div>
            <Card>
              <CardHeader><CardTitle className="text-base">Latest abnormal results</CardTitle></CardHeader>
              <CardContent className="divide-y text-sm">
                {flagged.length === 0 && <p className="font-medium text-foreground/80">No abnormal results.</p>}
                {flagged.map((f) => (
                  <p key={f.id} className="flex justify-between gap-2 py-1"><span>{f.name} <span className="text-xs font-medium text-foreground/80">{f.panel}</span></span><span className="font-semibold text-destructive">{f.points.at(-1)?.value} {f.unit}</span></p>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Bills</CardTitle></CardHeader>
              <CardContent className="divide-y text-sm">
                {bills.length === 0 && <p className="font-medium text-foreground/80">No bills.</p>}
                {bills.map((b) => (
                  <p key={b.id} className="flex justify-between gap-2 py-1">
                    <a className="hover:underline" href={`/api/pdf/bill/${b.id}`} target="_blank" rel="noopener noreferrer">{b.billNumber} · {ordinalDate(b.issuedAt)}</a>
                    <span>{rupees(Number(b.netAmount))}{Number(b.balanceDue) > 0 && <span className="text-destructive"> · due {rupees(Number(b.balanceDue))}</span>}</span>
                  </p>
                ))}
              </CardContent>
            </Card>
            <PatientAttachments patientId={id} compact />
          </div>
        )}
      </div>
    </div>
  )
}
