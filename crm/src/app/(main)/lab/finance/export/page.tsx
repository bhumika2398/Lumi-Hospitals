import { getLabUser } from "@/lib/lab/session"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { dayText, groupSum, live, loadExpenses, loadLabBills, loadPayments, loadRefunds, modeText, readRange, testLines, timeText, type RangeParams } from "@/components/lab/finance/data"
import { DataTable, HeadOnly, PageTitle, Panel, RangeBar, rangeText } from "@/components/lab/finance/ui"

export default async function LabFinanceExportPage({ searchParams }: { searchParams: Promise<RangeParams> }) {
  const user = await getLabUser()
  if (user.role !== "LAB_HEAD") return <HeadOnly />

  const range = readRange(await searchParams)
  const [all, payments, refunds, expenses] = await Promise.all([loadLabBills(range), loadPayments(range), loadRefunds(range), loadExpenses(range)])
  const rows = live(all)
  const tests = testLines(rows)
  const wise = (head: string, list: ReturnType<typeof groupSum>) => [[head, "Count", "Amount"], ...list.map((g) => [g.label, String(g.count), String(g.amount)])]

  // [file name, data set, contents, csv]
  const sets: [string, string, string, string[][]][] = [
    ["bills", "Bill list", "Every bill with patient, referral, amounts and status", [["Date", "Bill", "Order", "UHID", "Patient", "Phone", "Type", "Referral", "Organisation", "Tests", "Total", "Concession", "Net", "Paid", "Due", "Status"], ...all.map((r) => [dayText(r.at), r.billNo, r.order.orderNo, r.uhid, r.patient, r.phone, r.order.patientType, r.order.referrer, r.order.organisation, r.order.tests.map((t) => t.name).join("; "), String(r.total), String(r.discount), String(r.net), String(r.paid), String(r.due), r.status])]],
    ["collections", "Collections", "Payments received, with mode and receiver", [["Time", "Receipt", "Bill", "UHID", "Patient", "Mode", "Reference", "Received by", "Amount"], ...payments.map((p) => [timeText(p.at), p.receipt, p.billNo, p.uhid, p.patient, modeText(p.method), p.reference, p.by, String(p.amount)])]],
    ["dues", "Outstanding dues", "Bills with a balance", [["Date", "Bill", "UHID", "Patient", "Phone", "Organisation", "Net", "Paid", "Due"], ...rows.filter((r) => r.due > 0).map((r) => [dayText(r.at), r.billNo, r.uhid, r.patient, r.phone, r.order.organisation, String(r.net), String(r.paid), String(r.due)])]],
    ["test-revenue", "Test-wise revenue", "Count and value per test", wise("Test", groupSum(tests, (t) => t.name, (t) => t.price))],
    ["department-revenue", "Department-wise revenue", "Count and value per department", wise("Department", groupSum(tests, (t) => t.department, (t) => t.price))],
    ["referral-revenue", "Referral-wise revenue", "Bills and value per referrer", wise("Referrer", groupSum(rows, (r) => r.order.referrer, (r) => r.net))],
    ["organisation-revenue", "Organisation-wise revenue", "Bills and value per organisation", wise("Organisation", groupSum(rows, (r) => r.order.organisation, (r) => r.net))],
    ["refunds", "Refunds", "Refunds raised against lab bills", [["Date", "Bill", "UHID", "Patient", "Reason", "Mode", "Status", "Amount"], ...refunds.map((r) => [dayText(r.at), r.billNo, r.uhid, r.patient, r.reason, modeText(r.method), r.status, String(r.amount)])]],
    ["expenses", "Expenses", "Laboratory expenses", [["Date", "Category", "Description", "Paid to", "Mode", "Status", "Amount"], ...expenses.map((e) => [e.date, e.category, e.description, e.paidTo, e.method, e.status, String(e.amount)])]],
  ]

  return (
    <div className="space-y-4">
      <PageTitle title="Export" sub={`Download finance data as CSV · ${rangeText(range)}`} />
      <RangeBar path="/lab/finance/export" range={range} />
      <Panel title="Data sets">
        <DataTable
          head={["Data set", "Contents", "Rows", "Download CSV"]}
          right={[2]}
          rows={sets.map(([slug, name, about, csv]) => [name, about, csv.length - 1, <ExportCsvButton key={slug} rows={csv} name={`lab-${slug}-${range.from}-to-${range.to}.csv`} />])}
        />
      </Panel>
    </div>
  )
}
