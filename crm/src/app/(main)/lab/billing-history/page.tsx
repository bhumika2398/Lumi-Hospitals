import Link from "next/link"
import { TestChips } from "@/components/lab/test-chips"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { CollectDueButton } from "@/components/lab/registration/collect-due"
import { dayRange, fmtDateTime, rupees, selectCls } from "@/components/lab/registration/shared"

const STATUSES = [["", "All statuses"], ["PAID", "Paid"], ["PARTIALLY_PAID", "Partially paid"], ["PENDING", "Unpaid"], ["DUE", "With dues"], ["CANCELLED", "Cancelled"]]

export default async function LabBillingHistoryPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; status?: string; q?: string; org?: string }> }) {
  await getLabUser()
  const sp = await searchParams
  const q = (sp.q ?? "").trim().slice(0, 80)
  const status = STATUSES.some(([v]) => v === sp.status) ? (sp.status ?? "") : ""
  const range = dayRange(sp.from, sp.to, 30)
  const org = ["In-house Lab", "Outsourced Labs", "Miscellaneous Test"].includes(sp.org ?? "") ? sp.org! : ""

  const orders = await prisma.labOrder.findMany({
    where: { billId: { not: null }, createdAt: range.filter, ...(org ? { organisation: org } : {}) },
    orderBy: { createdAt: "desc" },
    include: { patient: true, tests: { select: { name: true } } },
    take: 2000,
  })
  const bills = new Map((await prisma.bill.findMany({ where: { id: { in: orders.map((o) => o.billId!) } } })).map((b) => [b.id, b]))
  const term = q.toLowerCase()
  const rows = orders
    .flatMap((o) => {
      const b = bills.get(o.billId!)
      if (!b) return []
      return [{
        billId: b.id,
        billNumber: b.billNumber,
        orderNo: o.orderNo,
        date: fmtDateTime(o.createdAt),
        patient: [o.patient.firstName, o.patient.lastName].filter(Boolean).join(" "),
        patientId: o.patientId,
        uhid: o.patient.uhid,
        phone: o.patient.phone,
        tests: o.tests.map((t) => t.name).join(", "),
        organisation: o.organisation,
        referrer: o.referrer,
        total: Number(b.totalAmount),
        concession: Number(b.discountAmount),
        net: Number(b.netAmount),
        paid: Number(b.amountPaid),
        due: b.status === "CANCELLED" ? 0 : Number(b.balanceDue),
        status: b.status as string,
        createdBy: o.createdByName,
      }]
    })
    .filter((r) => !status || (status === "DUE" ? r.due > 0 : r.status === status))
    .filter((r) => !term || [r.billNumber, r.orderNo, r.patient, r.uhid, r.phone, r.organisation, r.referrer].some((v) => v.toLowerCase().includes(term)))

  const live = rows.filter((r) => r.status !== "CANCELLED")
  const sum = (k: "concession" | "net" | "paid" | "due") => live.reduce((s, r) => s + r[k], 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{org === "Miscellaneous Test" ? "Miscellaneous Billing History" : org === "Outsourced Labs" ? "Outsourced Labs Billing History" : "Billing History"}</h1>
        <ExportCsvButton
          name={`lab-bills-${range.from}-to-${range.to}.csv`}
          rows={[
            ["Date", "Bill No", "Order No", "Patient", "Patient ID", "Phone", "Tests", "Organisation", "Referral", "Total", "Concession", "Net", "Paid", "Due", "Status", "Billed by"],
            ...rows.map((r) => [r.date, r.billNumber, r.orderNo, r.patient, r.uhid, r.phone, r.tests, r.organisation, r.referrer, String(r.total), String(r.concession), String(r.net), String(r.paid), String(r.due), r.status, r.createdBy]),
          ]}
        />
      </div>
      <form key={`${range.from}${range.to}${status}${q}${org}`} className="lab-toolbar flex flex-wrap items-end gap-2 text-xs">
        <label>From<Input type="date" name="from" defaultValue={range.from} /></label>
        <label>To<Input type="date" name="to" defaultValue={range.to} /></label>
        <label>Organisation<select name="org" defaultValue={org} className={selectCls}><option value="">All</option><option>In-house Lab</option><option>Outsourced Labs</option><option>Miscellaneous Test</option></select></label>
        <label>Status<select name="status" defaultValue={status} className={selectCls}>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="min-w-56 flex-1">Search<Input name="q" defaultValue={q} placeholder="Bill no, order no, patient, ID, phone, organisation" /></label>
        <Button type="submit">Filter</Button>
        <Button variant="ghost" nativeButton={false} render={<Link href="/lab/billing-history">Reset</Link>} />
      </form>
      <div className="grid gap-2 sm:grid-cols-5">
        {([["Bills", String(live.length)], ["Net billed", rupees(sum("net"))], ["Concession", rupees(sum("concession"))], ["Collected", rupees(sum("paid"))], ["Due", rupees(sum("due"))]] as const).map(([l, v]) => (
          <Card key={l}><CardContent><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-semibold">{v}</p></CardContent></Card>
        ))}
      </div>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                {["Date", "Bill No", "Patient", "Tests", "Organisation / Referral", "Amount", "Due / Status", "Actions"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.billId} className="border-b align-top">
                  <td className="p-2 whitespace-nowrap">{r.date}<span className="block text-xs text-muted-foreground">{r.createdBy}</span></td>
                  <td className="p-2 font-mono text-xs">{r.billNumber}<span className="block text-muted-foreground">{r.orderNo}</span></td>
                  <td className="p-2"><Link className="font-medium underline" href={`/lab/patient/${r.patientId}`}>{r.patient}</Link><span className="block text-xs text-muted-foreground">{r.uhid}</span></td>
                  <td className="p-2 text-xs"><TestChips items={r.tests.split(", ")} /></td>
                  <td className="p-2 text-xs">{r.organisation}<span className="block text-muted-foreground">{r.referrer}</span></td>
                  <td className="p-2 text-right whitespace-nowrap">
                    <span className="font-bold">{rupees(r.total)}</span>
                    <span className="block text-xs text-muted-foreground">Concession {rupees(r.concession)}</span>
                    <span className="block text-xs text-muted-foreground">Paid {rupees(r.paid)}</span>
                  </td>
                  <td className="p-2 whitespace-nowrap">
                    <span className={`block ${r.due > 0 ? "font-bold text-destructive" : ""}`}>{rupees(r.due)}</span>
                    <Badge variant={r.status === "PAID" ? "default" : "outline"}>{r.status.replace("_", " ")}</Badge>
                  </td>
                  <td className="p-2">
                    <div className="flex flex-col items-start gap-1">
                      {r.due > 0 && <CollectDueButton billId={r.billId} billNumber={r.billNumber} due={r.due} />}
                      <Button size="sm" variant="outline" nativeButton={false} render={<a href={`/api/pdf/bill/${r.billId}`} target="_blank" rel="noopener noreferrer">Invoice</a>} />
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-muted-foreground">No laboratory bills for these filters.</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
