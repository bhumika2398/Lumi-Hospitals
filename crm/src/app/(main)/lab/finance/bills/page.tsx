import Link from "next/link"
import { PATIENT_TYPES } from "@/components/lab/registration/shared"
import { TestChips } from "@/components/lab/test-chips"
import { getLabUser } from "@/lib/lab/session"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { live, loadLabBills, readRange, rs, sum, timeText, type RangeParams } from "@/components/lab/finance/data"
import { DataTable, HeadOnly, PageTitle, Panel, RangeBar, rangeText, selectClass, Tiles } from "@/components/lab/finance/ui"
import { CollectDueButton, PrintButton } from "@/components/lab/finance/client"

const STATUS: Record<string, string> = { PAID: "Paid", PARTIALLY_PAID: "Partially paid", PENDING: "Unpaid", CANCELLED: "Cancelled", REFUNDED: "Refunded", DUE: "Has due" }

type Params = RangeParams & { q?: string; status?: string; organisation?: string; referrer?: string; type?: string }

export default async function LabBillListPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await getLabUser()
  if (user.role !== "LAB_HEAD") return <HeadOnly />

  const sp = await searchParams
  const range = readRange(sp)
  const all = await loadLabBills(range)
  const { q = "", status = "", organisation = "", referrer = "", type = "" } = sp
  const needle = q.trim().toLowerCase()
  const rows = all.filter(
    (r) =>
      (!needle || [r.patient, r.uhid, r.phone, r.billNo, r.order.orderNo].some((v) => v.toLowerCase().includes(needle))) &&
      (!status || (status === "DUE" ? r.due > 0 : r.status === status)) &&
      (!organisation || r.order.organisation === organisation) &&
      (!referrer || r.order.referrer === referrer) &&
      (!type || r.order.patientType === type),
  )
  const counted = live(rows)
  const options = (values: string[], current: string): [string, string][] => [...new Set([...values, ...(current ? [current] : [])])].sort().map((v) => [v, v])
  const selects: [string, string, string, [string, string][]][] = [
    ["status", "All statuses", status, Object.entries(STATUS)],
    ["organisation", "All organisations", organisation, options(all.map((r) => r.order.organisation), organisation)],
    ["referrer", "All referrers", referrer, options(all.map((r) => r.order.referrer), referrer)],
    ["type", "All patient types", type, ["OPD", "OPIP", "ICU", "OT", "Emergency", "Labour Room", "NICU"].map((v) => [v, v])],
  ]
  const csv = [
    ["Date", "Bill", "Order", "UHID", "Patient", "Referral", "Organisation", "Total", "Concession", "Net", "Paid", "Due", "Status"],
    ...rows.map((r) => [timeText(r.at), r.billNo, r.order.orderNo, r.uhid, r.patient, r.order.referrer, r.order.organisation, String(r.total), String(r.discount), String(r.net), String(r.paid), String(r.due), STATUS[r.status] ?? r.status]),
  ]
  const money = [sum(counted, (r) => r.total), sum(counted, (r) => r.discount), sum(counted, (r) => r.net), sum(counted, (r) => r.paid), sum(counted, (r) => r.due)]

  return (
    <div className="space-y-4">
      <PageTitle title="Bill List" sub={`${rows.length} bills · ${rangeText(range)}`}>
        <ExportCsvButton rows={csv} name={`lab-bill-list-${range.from}-to-${range.to}.csv`} />
        <PrintButton />
      </PageTitle>
      <RangeBar path="/lab/finance/bills" range={range} keep={{ q, status, organisation, referrer, type }}>
        <Input key={q} name="q" defaultValue={q} placeholder="Patient, UHID, phone, bill or order no" className="w-64" aria-label="Search" />
        {selects.map(([name, label, value, opts]) => (
          <select key={name + value} name={name} defaultValue={value} aria-label={label} className={selectClass}>
            <option value="">{label}</option>
            {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ))}
        <Link href="/lab/finance/bills" className="text-sm text-primary hover:underline">Clear</Link>
      </RangeBar>
      <Tiles items={[["Total", rs(money[0])], ["Concession", rs(money[1])], ["Net", rs(money[2])], ["Paid", rs(money[3])], ["Due", rs(money[4])]]} />
      <Panel title="Bills">
        <DataTable
          head={["Date", "Bill / Order no", "Patient", "Referrer / Organisation", "Tests", "Net / Total", "Paid / Due", "Actions"]}
          right={[5, 6]}
          rows={rows.map((r) => {
            return [
              <span key="d" className="nowrap">{timeText(r.at)}</span>,
              <span key="b" className="nowrap">{r.billNo}<span className="block text-xs text-muted-foreground">{r.order.orderNo}</span></span>,
              <Link key="p" href={`/lab/patient/${r.order.patientId}`} className="hover:underline">{r.patient}<span className="block text-xs text-muted-foreground">{r.uhid}</span></Link>,
              <span key="r">{r.order.referrer}<span className="block text-xs text-muted-foreground">{r.order.organisation}</span></span>,
              <TestChips key="t" items={r.order.tests.map((t) => t.name)} />,
              <span key="n" className="nowrap">{rs(r.net)}<span className="block text-xs text-muted-foreground">Total {rs(r.total)}</span><span className="block text-xs text-muted-foreground">Concession {rs(r.discount)}</span></span>,
              <span key="p2" className="nowrap">{rs(r.paid)}<span className={`block text-xs ${r.due > 0 ? "font-semibold text-destructive" : "text-muted-foreground"}`}>Due {rs(r.due)}</span><span className="mt-1 block"><Badge variant={r.status === "PAID" ? "secondary" : r.status === "CANCELLED" ? "outline" : "destructive"}>{STATUS[r.status] ?? r.status}</Badge></span></span>,
              <span key="a" className="flex flex-col items-start gap-1 whitespace-nowrap print:hidden">
                <a className="text-primary hover:underline" href={`/api/pdf/bill/${r.billId}`} target="_blank" rel="noopener noreferrer">Invoice</a>
                <a className="text-primary hover:underline" href={`/api/pdf/bill/${r.billId}?download=1`}>Download</a>
                {r.due > 0 && <CollectDueButton billId={r.billId} billNo={r.billNo} due={r.due} />}
              </span>,
            ]
          })}
          foot={["Total", "", "", "", "", <span key="n" className="nowrap">{rs(money[2])}<span className="block text-xs">Total {rs(money[0])}</span><span className="block text-xs">Concession {rs(money[1])}</span></span>, <span key="p" className="nowrap">{rs(money[3])}<span className="block text-xs">Due {rs(money[4])}</span></span>, ""]}
        />
      </Panel>
    </div>
  )
}
