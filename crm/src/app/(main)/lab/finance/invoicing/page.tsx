import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { Badge } from "@/components/ui/badge"
import { dayText, live, loadLabBills, readRange, rs, sum, type RangeParams } from "@/components/lab/finance/data"
import { DataTable, HeadOnly, PageTitle, Panel, RangeBar, rangeText, selectClass } from "@/components/lab/finance/ui"
import { GenerateInvoiceButton, InvoiceActions, PrintButton } from "@/components/lab/finance/client"

interface Invoice {
  invoiceNo: string
  organisation: string
  date: string
  from: string
  to: string
  orderIds?: string[]
  lines?: { date: string; orderNo: string; billNo: string; uhid: string; patient: string; tests: string; net: number; received: number; due: number }[]
  net: number
  received: number
  amount: number
  status: string
  paidOn?: string
  method?: string
  reference?: string
}

type Params = RangeParams & { organisation?: string; invoice?: string }

const lineCsv = (i: Invoice) => [
  ["Date", "Order", "Bill", "UHID", "Patient", "Tests", "Amount", "Received", "Payable"],
  ...(i.lines ?? []).map((l) => [l.date, l.orderNo, l.billNo, l.uhid, l.patient, l.tests, String(l.net), String(l.received), String(l.due)]),
]

export default async function LabInvoicingPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await getLabUser()
  if (user.role !== "LAB_HEAD") return <HeadOnly />

  const sp = await searchParams
  const records = await prisma.labRecord.findMany({ where: { kind: "invoices" }, orderBy: { createdAt: "desc" } })
  const invoices = records.map((r) => ({ id: r.id, createdBy: r.createdBy, ...(r.data as unknown as Invoice) }))

  // printable view of one invoice
  const one = invoices.find((i) => i.id === sp.invoice)
  if (one) {
    return (
      <div className="space-y-4">
        <PageTitle title={`Invoice ${one.invoiceNo}`} sub={`Lumi Hospital · Laboratory · dated ${dayText(one.date)}`}>
          <Link href="/lab/finance/invoicing" className="text-sm text-primary hover:underline">Back to invoicing</Link>
          <ExportCsvButton rows={lineCsv(one)} name={`${one.invoiceNo}.csv`} />
          <PrintButton label="Print invoice" />
          <InvoiceActions id={one.id} invoiceNo={one.invoiceNo} status={one.status} />
        </PageTitle>
        <Panel title={`Bill to: ${one.organisation}`} action={<Badge variant={one.status === "Paid" ? "secondary" : "destructive"}>{one.status}</Badge>}>
          <p className="mb-3 text-sm text-muted-foreground">
            Services from {dayText(one.from)} to {dayText(one.to)} · raised by {one.createdBy}
            {one.paidOn ? ` · paid on ${dayText(one.paidOn)} by ${one.method}${one.reference ? ` (${one.reference})` : ""}` : ""}
          </p>
          <DataTable
            head={["Date", "Order no", "Bill no", "Patient", "Tests", "Amount", "Received", "Payable"]}
            right={[5, 6, 7]}
            rows={(one.lines ?? []).map((l) => [dayText(l.date), l.orderNo, l.billNo, `${l.patient} (${l.uhid})`, l.tests, rs(l.net), rs(l.received), rs(l.due)])}
            foot={["Total", "", "", "", "", rs(one.net), rs(one.received), rs(one.amount)]}
          />
          <p className="mt-10 text-right text-sm">Authorised signatory</p>
        </Panel>
      </div>
    )
  }

  const range = readRange(sp)
  const organisation = sp.organisation ?? ""
  const billed = new Set(invoices.flatMap((i) => i.orderIds ?? []))
  const open = live(await loadLabBills(range)).filter((r) => r.status !== "REFUNDED" && !["In-house Lab", "Outsourced Labs", "Miscellaneous Test"].includes(r.order.organisation) && !billed.has(r.order.id))
  const names = [...new Set(open.map((r) => r.order.organisation))].sort()
  const shown = organisation ? names.filter((n) => n === organisation) : names
  const summary = [
    ["Invoice", "Date", "Organisation", "From", "To", "Amount", "Received before", "Payable", "Status"],
    ...invoices.map((i) => [i.invoiceNo, i.date, i.organisation, i.from, i.to, String(i.net), String(i.received), String(i.amount), i.status]),
  ]

  return (
    <div className="space-y-4">
      <PageTitle title="Invoicing" sub={`Organisation invoices · unbilled orders for ${rangeText(range)}`}>
        <ExportCsvButton rows={summary} name="lab-organisation-invoices.csv" />
        <PrintButton />
      </PageTitle>
      <RangeBar path="/lab/finance/invoicing" range={range} keep={{ organisation }}>
        <select key={organisation} name="organisation" defaultValue={organisation} aria-label="Organisation" className={selectClass}>
          <option value="">All organisations</option>
          {[...new Set([...names, ...(organisation ? [organisation] : [])])].map((n) => <option key={n}>{n}</option>)}
        </select>
      </RangeBar>
      {!shown.length && <Panel title="Unbilled orders"><p className="text-sm text-muted-foreground">No unbilled organisation orders in this period.</p></Panel>}
      {shown.map((name) => {
        const rows = open.filter((r) => r.order.organisation === name)
        return (
          <Panel key={name} title={`${name} · ${rows.length} unbilled · payable ${rs(sum(rows, (r) => r.due))}`} action={<span className="print:hidden"><GenerateInvoiceButton organisation={name} from={range.from} to={range.to} /></span>}>
            <details>
              <summary className="cursor-pointer text-sm text-primary">Show orders</summary>
              <DataTable
                head={["Date", "Order no", "Bill no", "Patient", "Amount", "Received", "Payable"]}
                right={[4, 5, 6]}
                rows={rows.map((r) => [dayText(r.at), r.order.orderNo, r.billNo, `${r.patient} (${r.uhid})`, rs(r.net), rs(r.paid), rs(r.due)])}
              />
            </details>
          </Panel>
        )
      })}
      <Panel title={`Invoices (${invoices.length})`}>
        <DataTable
          head={["Invoice no", "Date", "Organisation", "Period", "Orders", "Amount", "Payable", "Status", "Actions"]}
          right={[4, 5, 6]}
          rows={invoices.map((i) => [
            i.invoiceNo,
            dayText(i.date),
            i.organisation,
            `${dayText(i.from)} to ${dayText(i.to)}`,
            i.orderIds?.length ?? 0,
            rs(i.net),
            rs(i.amount),
            <Badge key="s" variant={i.status === "Paid" ? "secondary" : "destructive"}>{i.status}</Badge>,
            <span key="a" className="flex items-center gap-2 whitespace-nowrap print:hidden">
              <Link className="text-primary hover:underline" href={`/lab/finance/invoicing?invoice=${i.id}`}>View / Print</Link>
              <InvoiceActions id={i.id} invoiceNo={i.invoiceNo} status={i.status} />
            </span>,
          ])}
        />
      </Panel>
    </div>
  )
}
