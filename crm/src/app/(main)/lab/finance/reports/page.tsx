import { getLabUser } from "@/lib/lab/session"
import { prisma } from "@/lib/prisma"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { dayText, groupSum, istDay, live, loadExpenses, loadLabBills, loadPayments, loadRefunds, modeText, readRange, rs, sum, timeText, type RangeParams } from "@/components/lab/finance/data"
import { DataTable, HeadOnly, PageTitle, Panel, RangeBar, rangeText, ReportPicker, Tiles } from "@/components/lab/finance/ui"
import { PrintButton } from "@/components/lab/finance/client"

const REPORTS = [["collection", "Collection"], ["dues", "Dues"], ["concession", "Concession"], ["refunds", "Refunds"], ["counter", "Cash counter"], ["expense", "Expense vs income"]] as const

interface Table {
  title: string
  head: string[]
  rows: (string | number)[][]
  money: number[]
}

export default async function LabFinancialReportsPage({ searchParams }: { searchParams: Promise<RangeParams & { report?: string }> }) {
  const user = await getLabUser()
  if (user.role !== "LAB_HEAD") return <HeadOnly />

  const sp = await searchParams
  const report = REPORTS.find(([k]) => k === sp.report)?.[0] ?? "collection"
  const range = readRange(sp)
  let tiles: [string, string][] = []
  const tables: Table[] = []

  if (report === "collection") {
    const payments = await loadPayments(range)
    const modes = groupSum(payments, (p) => modeText(p.method), (p) => p.amount)
    tiles = [["Collected", rs(sum(payments, (p) => p.amount))], ["Receipts", String(payments.length)], ...modes.map((m): [string, string] => [m.label, rs(m.amount)])]
    tables.push({ title: "Collections", head: ["Time", "Receipt no", "Bill no", "UHID", "Patient", "Mode", "Reference", "Received by", "Amount"], money: [8], rows: payments.map((p) => [timeText(p.at), p.receipt, p.billNo, p.uhid, p.patient, modeText(p.method), p.reference, p.by, p.amount]) })
  } else if (report === "dues") {
    const rows = live(await loadLabBills(range)).filter((r) => r.due > 0)
    const now = new Date()
    const age = (d: Date) => Math.floor((now.getTime() - d.getTime()) / 86_400_000)
    tiles = [["Outstanding", rs(sum(rows, (r) => r.due))], ["Bills with due", String(rows.length)], ["Older than 7 days", rs(sum(rows.filter((r) => age(r.at) > 7), (r) => r.due))], ["Older than 30 days", rs(sum(rows.filter((r) => age(r.at) > 30), (r) => r.due))]]
    tables.push({ title: "Dues", head: ["Date", "Bill no", "UHID", "Patient", "Phone", "Referrer", "Organisation", "Age (days)", "Net", "Paid", "Due"], money: [8, 9, 10], rows: rows.map((r) => [dayText(r.at), r.billNo, r.uhid, r.patient, r.phone, r.order.referrer, r.order.organisation, age(r.at), r.net, r.paid, r.due]) })
  } else if (report === "concession") {
    const all = live(await loadLabBills(range))
    const rows = all.filter((r) => r.discount > 0)
    const given = sum(rows, (r) => r.discount)
    const gross = sum(all, (r) => r.total)
    tiles = [["Concession", rs(given)], ["Bills with concession", String(rows.length)], ["Share of gross billing", `${gross ? Math.round((given / gross) * 1000) / 10 : 0}%`]]
    tables.push({ title: "Concessions", head: ["Date", "Bill no", "UHID", "Patient", "Referrer", "Billed by", "Total", "Concession", "%", "Net"], money: [6, 7, 9], rows: rows.map((r) => [dayText(r.at), r.billNo, r.uhid, r.patient, r.order.referrer, r.order.createdByName, r.total, r.discount, r.total ? Math.round((r.discount / r.total) * 100) : 0, r.net]) })
  } else if (report === "refunds") {
    const refunds = await loadRefunds(range)
    tiles = [["Refunded", rs(sum(refunds.filter((r) => r.status === "COMPLETED"), (r) => r.amount))], ["Requests", String(refunds.length)], ["Awaiting", rs(sum(refunds.filter((r) => r.status === "PENDING" || r.status === "APPROVED"), (r) => r.amount))]]
    tables.push({ title: "Refunds", head: ["Date", "Bill no", "UHID", "Patient", "Reason", "Mode", "Status", "Processed by", "Amount"], money: [8], rows: refunds.map((r) => [dayText(r.at), r.billNo, r.uhid, r.patient, r.reason, modeText(r.method), r.status, r.by, r.amount]) })
  } else if (report === "counter") {
    const payments = await loadPayments(range)
    const sessions = await prisma.cashSession.findMany({ where: { openedAt: { gte: range.gte, lte: range.lte } }, include: { openedBy: true, closedBy: true }, orderBy: { openedAt: "desc" } })
    const keyOf = (p: (typeof payments)[number]) => `${istDay(p.at)}|${p.by}`
    const of = (mode: string, list: typeof payments) => sum(list.filter((p) => p.method === mode), (p) => p.amount)
    tiles = [["Cash in hand (lab)", rs(of("CASH", payments))], ["Non-cash", rs(sum(payments.filter((p) => p.method !== "CASH"), (p) => p.amount))], ["Total", rs(sum(payments, (p) => p.amount))]]
    tables.push({
      title: "Cashier-wise collection",
      head: ["Date", "Received by", "Receipts", "Cash", "Card", "UPI", "Net banking", "Total"],
      money: [3, 4, 5, 6, 7],
      rows: [...new Set(payments.map(keyOf))].map((k) => {
        const list = payments.filter((p) => keyOf(p) === k)
        return [dayText(list[0].at), list[0].by, list.length, of("CASH", list), of("CARD", list), of("UPI", list), of("NET_BANKING", list), sum(list, (p) => p.amount)]
      }),
    })
    // counter sessions are hospital-wide, shown for reconciling the lab's cash
    tables.push({
      title: "Cash counter sessions",
      head: ["Opened", "Opened by", "Closed", "Closed by", "Status", "Opening", "Expected closing", "Actual closing"],
      money: [5, 6, 7],
      rows: sessions.map((s) => [timeText(s.openedAt), s.openedBy.name, s.closedAt ? timeText(s.closedAt) : "—", s.closedBy?.name ?? "—", s.status === "OPEN" ? "Open" : "Closed", Number(s.openingBalance), Number(s.expectedClosing ?? 0), Number(s.closingBalance ?? 0)]),
    })
  } else {
    const [payments, expenses, allRefunds] = await Promise.all([loadPayments(range), loadExpenses(range), loadRefunds(range)])
    const refunds = allRefunds.filter((r) => r.status === "COMPLETED")
    const income = sum(payments, (p) => p.amount)
    const spent = sum(expenses, (e) => e.amount)
    const back = sum(refunds, (r) => r.amount)
    tiles = [["Income (collected)", rs(income)], ["Refunds", rs(back)], ["Expenses", rs(spent)], ["Net", rs(income - back - spent)]]
    const days = [...new Set([...payments.map((p) => istDay(p.at)), ...refunds.map((r) => istDay(r.at)), ...expenses.map((e) => e.date)])].sort().reverse()
    tables.push({
      title: "Day-wise income and expense",
      head: ["Date", "Income", "Refunds", "Expenses", "Net"],
      money: [1, 2, 3, 4],
      rows: days.map((d) => {
        const i = sum(payments.filter((p) => istDay(p.at) === d), (p) => p.amount)
        const r = sum(refunds.filter((x) => istDay(x.at) === d), (x) => x.amount)
        const e = sum(expenses.filter((x) => x.date === d), (x) => x.amount)
        return [dayText(d), i, r, e, i - r - e]
      }),
    })
    tables.push({ title: "Expenses", head: ["Date", "Category", "Description", "Paid to", "Mode", "Status", "Amount"], money: [6], rows: expenses.map((e) => [dayText(e.date), e.category, e.description, e.paidTo, e.method, e.status, e.amount]) })
  }

  const name = REPORTS.find(([k]) => k === report)![1]
  return (
    <div className="space-y-4">
      <PageTitle title="Financial Reports" sub={`${name} report · ${rangeText(range)}`}>
        <PrintButton />
      </PageTitle>
      <ReportPicker path="/lab/finance/reports" range={range} current={report} reports={REPORTS} />
      <RangeBar path="/lab/finance/reports" range={range} keep={{ report }} />
      <Tiles items={tiles} />
      {tables.map((t) => (
        <Panel key={t.title} title={t.title} action={<span className="print:hidden"><ExportCsvButton rows={[t.head, ...t.rows.map((r) => r.map(String))]} name={`lab-${t.title.toLowerCase().replace(/\W+/g, "-")}-${range.from}-to-${range.to}.csv`} /></span>}>
          <DataTable
            head={t.head}
            right={t.money}
            rows={t.rows.map((r) => r.map((c, i) => (t.money.includes(i) ? rs(Number(c)) : c)))}
            foot={t.rows.length ? t.head.map((_, i) => (i === 0 ? "Total" : t.money.includes(i) ? rs(sum(t.rows, (r) => Number(r[i]))) : "")) : undefined}
          />
        </Panel>
      ))}
    </div>
  )
}
