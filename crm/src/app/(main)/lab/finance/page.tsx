import Link from "next/link"
import { getLabUser } from "@/lib/lab/session"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { dayText, groupSum, istDay, live, loadExpenses, loadLabBills, loadPayments, loadRefunds, modeText, readRange, rs, sum, testLines, timeText, type RangeParams } from "@/components/lab/finance/data"
import { DataTable, HeadOnly, PageTitle, RangeBar, rangeText } from "@/components/lab/finance/ui"
import { AreaTrend, Donut, Kpi, RankBars, Section, SERIES } from "@/components/lab/dash"
import { AlertCircle, Banknote, Building2, Calculator, FileText, FlaskConical, Hospital, Percent, ReceiptText, Stethoscope, TrendingUp, Undo2, Users, Wallet } from "lucide-react"
import { CollectDueButton, PrintButton } from "@/components/lab/finance/client"

export default async function LabFinancePage({ searchParams }: { searchParams: Promise<RangeParams> }) {
  const user = await getLabUser()
  if (user.role !== "LAB_HEAD") return <HeadOnly />

  const range = readRange(await searchParams)
  const [all, payments, refunds, expenses] = await Promise.all([loadLabBills(range), loadPayments(range), loadRefunds(range), loadExpenses(range)])
  const rows = live(all)
  const billed = sum(rows, (r) => r.net)
  const collected = sum(payments, (p) => p.amount)
  const spent = sum(expenses, (e) => e.amount)
  const refunded = sum(refunds.filter((r) => r.status === "COMPLETED"), (r) => r.amount)

  // daily revenue; by month when the period is long
  const days = Math.max(1, Math.round((range.lte.getTime() - range.gte.getTime()) / 86_400_000))
  const byMonth = days > 62
  const bucket = (d: Date) => istDay(d).slice(0, byMonth ? 7 : 10)
  const keys = [...new Set(Array.from({ length: Math.min(days, 1100) }, (_, i) => bucket(new Date(range.gte.getTime() + i * 86_400_000))))]
  const label = (k: string) => new Date(`${byMonth ? `${k}-01` : k}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", ...(byMonth ? { month: "short", year: "2-digit" } : { day: "2-digit", month: "short" }) })
  const trend = keys.map((k) => ({ label: label(k), amount: sum(rows.filter((r) => bucket(r.at) === k), (r) => r.net) }))

  const tests = testLines(rows)
  const outstanding = rows.filter((r) => r.due > 0).sort((a, b) => b.due - a.due)
  const csv = [
    ["Date", "Bill", "Order", "UHID", "Patient", "Referral", "Organisation", "Net", "Paid", "Due"],
    ...rows.map((r) => [dayText(r.at), r.billNo, r.order.orderNo, r.uhid, r.patient, r.order.referrer, r.order.organisation, String(r.net), String(r.paid), String(r.due)]),
  ]
  const period = `from=${range.from}&to=${range.to}`

  const due = sum(rows, (r) => r.due)
  const patients = new Set(rows.map((r) => r.uhid)).size
  const net = collected - refunded - spent

  return (
    <div className="space-y-4">
      <PageTitle title="Finance Dashboard" sub={rangeText(range)}>
        <ExportCsvButton rows={csv} name={`lab-finance-${range.from}-to-${range.to}.csv`} />
        <PrintButton />
      </PageTitle>
      <RangeBar path="/lab/finance" range={range} />

      {/* the four numbers that matter first, then the detail behind them */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={ReceiptText} tone="blue" label="Billed" value={rs(billed)} sub={`${rows.length} bills`} href={`/lab/finance/bills?${period}`} />
        <Kpi icon={Wallet} tone="green" label="Collected" value={rs(collected)} sub={billed ? `${Math.round((collected / billed) * 100)}% of billed` : "No bills"} href={`/lab/finance/reports?report=collection&${period}`} />
        <Kpi icon={AlertCircle} tone="red" label="Due" value={rs(due)} sub={`${outstanding.length} bills pending`} href={`/lab/finance/bills?${period}&status=DUE`} />
        <Kpi icon={TrendingUp} tone="violet" label="Net" value={rs(net)} sub="Collected - refunds - expenses" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Kpi icon={FileText} tone="slate" label="Bills" value={rows.length} />
        <Kpi icon={Users} tone="teal" label="Patients" value={patients} />
        <Kpi icon={Calculator} tone="blue" label="Average bill" value={rs(rows.length ? Math.round(billed / rows.length) : 0)} />
        <Kpi icon={Percent} tone="amber" label="Concession" value={rs(sum(rows, (r) => r.discount))} />
        <Kpi icon={Banknote} tone="red" label="Expenses" value={rs(spent)} href="/lab/m/expenses" />
        <Kpi icon={Undo2} tone="slate" label="Refunds" value={rs(refunded)} />
      </div>

      <Section icon={TrendingUp} title={byMonth ? "Monthly revenue trend" : "Daily revenue trend"}>
        <AreaTrend data={trend} format={rs} />
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section icon={Wallet} title="Payment mode split">
          <Donut data={groupSum(payments, (p) => modeText(p.method), (p) => p.amount)} format={rs} center="collected" />
        </Section>
        <Section icon={Building2} title="Department revenue">
          <Donut data={groupSum(tests, (t) => t.department, (t) => t.price)} format={rs} center="all departments" />
        </Section>
        <Section icon={FlaskConical} title="Top tests">
          <RankBars data={groupSum(tests, (t) => t.name, (t) => t.price)} format={rs} />
        </Section>
        <Section icon={Stethoscope} title="Referral-wise revenue">
          <RankBars data={groupSum(rows, (r) => r.order.referrer, (r) => r.net)} format={rs} color={SERIES[1]} />
        </Section>
        <Section icon={Hospital} title="Hospital and clinic (organisation) revenue">
          <RankBars data={groupSum(rows, (r) => r.order.organisation, (r) => r.net)} format={rs} color={SERIES[3]} />
        </Section>
        <Section icon={Banknote} title="Expenses by category">
          <RankBars data={groupSum(expenses, (e) => e.category, (e) => e.amount)} format={rs} color={SERIES[4]} />
        </Section>
      </div>

      <Section icon={AlertCircle} title={`Outstanding (${outstanding.length})`} action={<Link href={`/lab/finance/bills?${period}&status=DUE`} className="text-primary hover:underline print:hidden">All dues</Link>}>
        <DataTable
          head={["Date", "Bill", "Patient", "Organisation", "Net", "Due", "Action"]}
          right={[4, 5]}
          rows={outstanding.slice(0, 15).map((r) => [
            dayText(r.at),
            <a key="b" className="text-primary hover:underline" href={`/api/pdf/bill/${r.billId}`} target="_blank" rel="noopener noreferrer">{r.billNo}</a>,
            r.patient,
            r.order.organisation,
            rs(r.net),
            rs(r.due),
            <span key="c" className="print:hidden"><CollectDueButton billId={r.billId} billNo={r.billNo} due={r.due} /></span>,
          ])}
        />
      </Section>
      <Section icon={ReceiptText} title="Recent payments" action={<Link href={`/lab/finance/reports?report=collection&${period}`} className="text-primary hover:underline print:hidden">Collection report</Link>}>
        <DataTable
          head={["Time", "Receipt", "Bill", "Patient", "Mode", "Received by", "Amount"]}
          right={[6]}
          rows={payments.slice(0, 15).map((p) => [timeText(p.at), p.receipt, p.billNo, p.patient, modeText(p.method), p.by, rs(p.amount)])}
        />
      </Section>
    </div>
  )
}
