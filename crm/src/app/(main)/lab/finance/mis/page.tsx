import { getLabUser } from "@/lib/lab/session"
import { prisma } from "@/lib/prisma"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { DEPARTMENT_TAT, TAT_HOURS } from "@/lib/lab/workflow"
import { dayText, istDay, live, loadLabBills, loadPayments, readRange, rs, sum, testLines, type LabBill, type RangeParams } from "@/components/lab/finance/data"
import { DataTable, HeadOnly, PageTitle, Panel, RangeBar, rangeText, ReportPicker } from "@/components/lab/finance/ui"
import { PrintButton } from "@/components/lab/finance/client"

const REPORTS = [["daily", "Daily"], ["monthly", "Monthly"], ["test", "Test-wise"], ["department", "Department-wise"], ["referral", "Doctor / Referral-wise"], ["tat", "TAT"]] as const

interface Table {
  head: string[]
  rows: (string | number)[][]
  money: number[] // columns shown as rupees
  total: number[] // columns summed in the footer
}

const by = <T,>(list: T[], key: (x: T) => string) => {
  const m = new Map<string, T[]>()
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x])
  return [...m]
}

function periodTable(label: string, rows: LabBill[], payments: { at: Date; amount: number }[], key: (d: Date) => string, show: (k: string) => string): Table {
  const keys = [...new Set([...rows.map((r) => key(r.at)), ...payments.map((p) => key(p.at))])].sort().reverse()
  return {
    head: [label, "Bills", "Patients", "Tests", "Total", "Concession", "Net billed", "Collected", "Due"],
    money: [4, 5, 6, 7, 8],
    total: [1, 3, 4, 5, 6, 7, 8],
    rows: keys.map((k) => {
      const r = rows.filter((x) => key(x.at) === k)
      return [show(k), r.length, new Set(r.map((x) => x.uhid)).size, testLines(r).length, sum(r, (x) => x.total), sum(r, (x) => x.discount), sum(r, (x) => x.net), sum(payments.filter((p) => key(p.at) === k), (p) => p.amount), sum(r, (x) => x.due)]
    }),
  }
}

export default async function LabMisPage({ searchParams }: { searchParams: Promise<RangeParams & { report?: string }> }) {
  const user = await getLabUser()
  if (user.role !== "LAB_HEAD") return <HeadOnly />

  const sp = await searchParams
  const report = REPORTS.find(([k]) => k === sp.report)?.[0] ?? "daily"
  const range = readRange(sp, report === "monthly" ? "year" : "month")
  const rows = live(await loadLabBills(range))
  let table: Table
  let detail: { head: string[]; rows: (string | number)[][] } | null = null

  if (report === "daily") {
    table = periodTable("Date", rows, await loadPayments(range), istDay, dayText)
  } else if (report === "monthly") {
    const month = (k: string) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", month: "long", year: "numeric" })
    table = periodTable("Month", rows, await loadPayments(range), (d) => istDay(d).slice(0, 7), month)
  } else if (report === "test" || report === "department") {
    const tests = testLines(rows)
    const all = sum(tests, (t) => t.price)
    const groups = by(tests, (t) => (report === "test" ? t.name : t.department))
      .map(([k, v]) => ({ k, v, amount: sum(v, (t) => t.price) }))
      .sort((a, b) => b.amount - a.amount)
    table = {
      head: [report === "test" ? "Test" : "Department", report === "test" ? "Department" : "Different tests", "Count", "Outsourced", "Revenue", "Share %"],
      money: [4],
      total: [2, 3, 4],
      rows: groups.map(({ k, v, amount }) => [k, report === "test" ? v[0].department : new Set(v.map((t) => t.name)).size, v.length, v.filter((t) => t.outsourced).length, amount, all ? Math.round((amount / all) * 1000) / 10 : 0]),
    }
  } else if (report === "referral") {
    const referrals = await prisma.labRecord.findMany({ where: { kind: "referrals" } })
    const commission = new Map(referrals.map((r) => r.data as Record<string, unknown>).map((d) => [String(d.name ?? ""), Number(d.commission) || 0]))
    const groups = by(rows, (r) => r.order.referrer).sort((a, b) => sum(b[1], (x) => x.net) - sum(a[1], (x) => x.net))
    table = {
      head: ["Doctor / Referrer", "Bills", "Patients", "Tests", "Net billed", "Concession", "Due", "Commission %", "Commission"],
      money: [4, 5, 6, 8],
      total: [1, 3, 4, 5, 6, 8],
      rows: groups.map(([k, v]) => {
        const net = sum(v, (x) => x.net)
        const pct = commission.get(k) ?? 0
        return [k, v.length, new Set(v.map((x) => x.uhid)).size, testLines(v).length, net, sum(v, (x) => x.discount), sum(v, (x) => x.due), pct, Math.round(net * pct) / 100]
      }),
    }
  } else {
    const tests = await prisma.labTest.findMany({
      where: { createdAt: { gte: range.gte, lte: range.lte }, receivedAt: { not: null }, stage: { notIn: ["CANCELLED", "REJECTED"] } },
      include: { order: { include: { patient: true } } },
      orderBy: { receivedAt: "desc" },
    })
    const now = new Date()
    const timed = tests.map((t) => {
      const target = DEPARTMENT_TAT[t.department] ?? (t.order.emergency ? TAT_HOURS.emergency : TAT_HOURS.routine)
      const hours = ((t.signedAt ?? now).getTime() - t.receivedAt!.getTime()) / 3_600_000
      return { t, target, hours: Math.round(hours * 10) / 10, late: hours > target, done: !!t.signedAt }
    })
    table = {
      head: ["Department", "Received", "Signed", "Pending", "Average TAT (h)", "Maximum TAT (h)", "Exceeded", "Within target %"],
      money: [],
      total: [1, 2, 3, 6],
      rows: by(timed, (x) => x.t.department).map(([k, v]) => {
        const done = v.filter((x) => x.done)
        const late = v.filter((x) => x.late).length
        return [k, v.length, done.length, v.length - done.length, done.length ? Math.round((sum(done, (x) => x.hours) / done.length) * 10) / 10 : "—", done.length ? Math.max(...done.map((x) => x.hours)) : "—", late, Math.round(((v.length - late) / v.length) * 100)]
      }),
    }
    detail = {
      head: ["Received", "Sample ID", "Patient", "Test", "Target (h)", "Taken (h)", "Result"],
      rows: timed.filter((x) => x.late).map((x) => [dayText(x.t.receivedAt!), x.t.sampleId, [x.t.order.patient.firstName, x.t.order.patient.lastName].filter(Boolean).join(" "), x.t.name, x.target, x.hours, x.done ? "Signed late" : "Still pending"]),
    }
  }

  const title = `${REPORTS.find(([k]) => k === report)![1]} report`
  const foot = table.rows.length
    ? table.head.map((_, i) => {
        if (i === 0) return "Total"
        if (!table.total.includes(i)) return ""
        const v = sum(table.rows, (r) => Number(r[i]) || 0)
        return table.money.includes(i) ? rs(v) : String(v)
      })
    : undefined

  return (
    <div className="space-y-4">
      <PageTitle title="MIS Reports" sub={`${title} · ${rangeText(range)}`}>
        <ExportCsvButton rows={[table.head, ...table.rows.map((r) => r.map(String))]} name={`lab-mis-${report}-${range.from}-to-${range.to}.csv`} />
        <PrintButton />
      </PageTitle>
      <ReportPicker path="/lab/finance/mis" range={range} current={report} reports={REPORTS} />
      <RangeBar path="/lab/finance/mis" range={range} keep={{ report }} />
      <Panel title={title}>
        <DataTable head={table.head} right={table.head.map((_, i) => i).slice(1)} rows={table.rows.map((r) => r.map((c, i) => (table.money.includes(i) ? rs(Number(c)) : c)))} foot={foot} />
      </Panel>
      {detail && (
        <Panel title={`Tests past TAT (${detail.rows.length})`} action={<span className="print:hidden"><ExportCsvButton rows={[detail.head, ...detail.rows.map((r) => r.map(String))]} name={`lab-mis-tat-exceeded-${range.from}-to-${range.to}.csv`} /></span>}>
          <DataTable head={detail.head} right={[4, 5]} rows={detail.rows} />
        </Panel>
      )}
    </div>
  )
}
