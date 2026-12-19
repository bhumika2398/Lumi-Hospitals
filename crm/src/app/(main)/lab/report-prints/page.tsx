import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { ReportPrintTable, type PrintRow } from "@/components/lab/registration/report-print-table"
import { dayRange, fmtDateTime, selectCls } from "@/components/lab/registration/shared"

export default async function LabReportPrintsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; print?: string; department?: string; q?: string }> }) {
  await getLabUser()
  const sp = await searchParams
  const q = (sp.q ?? "").trim().slice(0, 80)
  const print = sp.print === "pending" || sp.print === "printed" ? sp.print : ""
  const department = sp.department ?? ""
  const range = dayRange(sp.from, sp.to, 30)
  const has = { contains: q, mode: "insensitive" as const }

  const [tests, departments] = await Promise.all([
    prisma.labTest.findMany({
      where: {
        stage: { in: ["SIGNED", "DISPATCHED"] },
        signedAt: range.filter,
        ...(print ? { printedAt: print === "pending" ? null : { not: null } } : {}),
        ...(department ? { department } : {}),
        ...(q ? { OR: [{ sampleId: has }, { name: has }, { order: { referrer: has } }, { order: { patient: { OR: [{ uhid: has }, { firstName: has }, { lastName: has }, { phone: has }] } } }] } : {}),
      },
      orderBy: { signedAt: "desc" },
      take: 500,
      include: { order: { include: { patient: true } } },
    }),
    prisma.labTest.findMany({ distinct: ["department"], select: { department: true }, orderBy: { department: "asc" } }),
  ])
  const dues = new Map(
    (await prisma.bill.findMany({ where: { id: { in: tests.flatMap((t) => (t.order.billId ? [t.order.billId] : [])) } }, select: { id: true, balanceDue: true } })).map((b) => [b.id, Number(b.balanceDue)]),
  )
  const rows: PrintRow[] = tests.map((t) => ({
    id: t.id,
    signedAt: t.signedAt ? fmtDateTime(t.signedAt) : "-",
    signedBy: t.signedByName ?? "",
    sampleId: t.sampleId,
    patient: [t.order.patient.firstName, t.order.patient.lastName].filter(Boolean).join(" "),
    patientId: t.order.patientId,
    uhid: t.order.patient.uhid,
    test: t.name,
    department: t.department,
    referrer: t.order.referrer,
    due: dues.get(t.order.billId ?? "") ?? 0,
    printedAt: t.printedAt ? fmtDateTime(t.printedAt) : "",
  }))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Report Prints</h1>
        <ExportCsvButton
          name={`lab-report-prints-${range.from}-to-${range.to}.csv`}
          rows={[["Signed on", "Signed by", "Sample ID", "Patient", "Patient ID", "Test", "Department", "Referral", "Due", "Printed on"], ...rows.map((r) => [r.signedAt, r.signedBy, r.sampleId, r.patient, r.uhid, r.test, r.department, r.referrer, String(r.due), r.printedAt])]}
        />
      </div>
      <form key={`${range.from}${range.to}${print}${department}${q}`} className="lab-toolbar flex flex-wrap items-end gap-2 text-xs">
        <label>From<Input type="date" name="from" defaultValue={range.from} /></label>
        <label>To<Input type="date" name="to" defaultValue={range.to} /></label>
        <label>Print status<select name="print" defaultValue={print} className={selectCls}><option value="">All</option><option value="pending">Print pending</option><option value="printed">Printed</option></select></label>
        <label>Department<select name="department" defaultValue={department} className={selectCls}><option value="">All</option>{departments.map((d) => <option key={d.department}>{d.department}</option>)}</select></label>
        <label className="min-w-56 flex-1">Search<Input name="q" defaultValue={q} placeholder="Sample ID, patient, ID, phone, test, referral" /></label>
        <Button type="submit">Filter</Button>
        <Button variant="ghost" nativeButton={false} render={<Link href="/lab/report-prints">Reset</Link>} />
      </form>
      <Card><CardContent><ReportPrintTable rows={rows} /></CardContent></Card>
    </div>
  )
}
