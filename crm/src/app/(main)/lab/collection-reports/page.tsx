import Link from "next/link"
import { prisma } from "@/lib/prisma"
import { getLabUser } from "@/lib/lab/session"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { dayRange, fmtDate, fmtDateTime, istDay, rupees, selectCls } from "@/components/lab/registration/shared"

const modeOf = (method: string, ref: string | null) =>
  method === "CARD" ? (ref?.startsWith("CREDIT") ? "Credit Card" : ref?.startsWith("DEBIT") ? "Debit Card" : "Card")
  : ref?.startsWith("CHEQUE") ? "Cheque"
  : method === "UPI" ? "UPI"
  : method.split("_").map((w) => w[0] + w.slice(1).toLowerCase()).join(" ")

function Summary({ title, first, rows, file }: { title: string; first: string; rows: [string, number, number][]; file: string }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">{title}</CardTitle>
        <ExportCsvButton name={file} rows={[[first, "Receipts", "Amount"], ...rows.map((r) => [r[0], String(r[1]), String(r[2])])]} />
      </CardHeader>
      <CardContent>
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="p-1 font-medium">{first}</th><th className="p-1 font-medium">Receipts</th><th className="p-1 text-right font-medium">Amount</th></tr></thead>
          <tbody>
            {rows.map(([k, n, amount]) => <tr key={k} className="border-b"><td className="p-1">{k}</td><td className="p-1">{n}</td><td className="p-1 text-right">{rupees(amount)}</td></tr>)}
            {rows.length === 0 && <tr><td colSpan={3} className="p-3 text-center text-muted-foreground">No collections</td></tr>}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}

export default async function LabCollectionReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; user?: string; mode?: string }> }) {
  await getLabUser()
  const sp = await searchParams
  const range = dayRange(sp.from, sp.to, 30)
  const payments = await prisma.payment.findMany({
    where: { status: "SUCCESS", paidAt: range.filter },
    orderBy: { paidAt: "desc" },
    include: { patient: true, receivedBy: { select: { name: true } }, bill: { select: { billNumber: true } } },
  })
  const labBills = new Map(
    (await prisma.labOrder.findMany({ where: { billId: { in: payments.flatMap((p) => (p.billId ? [p.billId] : [])) } }, select: { billId: true, orderNo: true } })).map((o) => [o.billId!, o.orderNo]),
  )
  const all = payments
    .filter((p) => p.billId && labBills.has(p.billId))
    .map((p) => ({
      id: p.id,
      at: p.paidAt,
      receipt: p.receiptNumber,
      bill: p.bill?.billNumber ?? "",
      order: labBills.get(p.billId!) ?? "",
      patient: [p.patient.firstName, p.patient.lastName].filter(Boolean).join(" "),
      uhid: p.patient.uhid,
      user: p.receivedBy?.name ?? "Not recorded",
      mode: modeOf(p.method, p.referenceNumber),
      reference: p.referenceNumber ?? "",
      amount: Number(p.amount),
    }))
  const users = [...new Set(all.map((r) => r.user))].sort()
  const modes = [...new Set(all.map((r) => r.mode))].sort()
  const rows = all.filter((r) => (!sp.user || r.user === sp.user) && (!sp.mode || r.mode === sp.mode))

  const group = (key: (r: (typeof rows)[number]) => string): [string, number, number][] => {
    const m = new Map<string, [number, number]>()
    for (const r of rows) {
      const [n, sum] = m.get(key(r)) ?? [0, 0]
      m.set(key(r), [n + 1, sum + r.amount])
    }
    return [...m].map(([k, [n, sum]]) => [k, n, sum])
  }
  const byDate = group((r) => istDay(r.at)).map(([k, n, sum]): [string, number, number] => [fmtDate(`${k}T12:00:00+05:30`), n, sum])
  const total = rows.reduce((s, r) => s + r.amount, 0)
  const suffix = `${range.from}-to-${range.to}.csv`

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Collection Reports</h1>
        <p className="text-sm">Total collected <strong className="text-lg">{rupees(total)}</strong> in {rows.length} receipt(s)</p>
      </div>
      <form key={`${range.from}${range.to}${sp.user}${sp.mode}`} className="lab-toolbar flex flex-wrap items-end gap-2 text-xs">
        <label>From<Input type="date" name="from" defaultValue={range.from} /></label>
        <label>To<Input type="date" name="to" defaultValue={range.to} /></label>
        <label>User<select name="user" defaultValue={sp.user ?? ""} className={selectCls}><option value="">All users</option>{users.map((u) => <option key={u}>{u}</option>)}</select></label>
        <label>Payment mode<select name="mode" defaultValue={sp.mode ?? ""} className={selectCls}><option value="">All modes</option>{modes.map((m) => <option key={m}>{m}</option>)}</select></label>
        <Button type="submit">Filter</Button>
        <Button variant="outline" nativeButton={false} render={<Link href={`/lab/collection-reports?from=${istDay()}&to=${istDay()}`}>Today</Link>} />
        <Button variant="ghost" nativeButton={false} render={<Link href="/lab/collection-reports">Reset</Link>} />
      </form>
      <div className="grid items-start gap-3 lg:grid-cols-3">
        <Summary title="Collection by date" first="Date" rows={byDate} file={`collection-by-date-${suffix}`} />
        <Summary title="Collection by user" first="User" rows={group((r) => r.user)} file={`collection-by-user-${suffix}`} />
        <Summary title="Collection by payment mode" first="Mode" rows={group((r) => r.mode)} file={`collection-by-mode-${suffix}`} />
      </div>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Receipts</CardTitle>
          <ExportCsvButton
            name={`collection-receipts-${suffix}`}
            rows={[["Date", "Receipt No", "Bill No", "Order No", "Patient", "Patient ID", "User", "Mode", "Reference", "Amount"], ...rows.map((r) => [fmtDateTime(r.at), r.receipt, r.bill, r.order, r.patient, r.uhid, r.user, r.mode, r.reference, String(r.amount)])]}
          />
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                {["Date", "Receipt No", "Bill No", "Patient", "User", "Mode", "Amount"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b">
                  <td className="p-2 whitespace-nowrap">{fmtDateTime(r.at)}</td>
                  <td className="p-2 font-mono text-xs">{r.receipt}</td>
                  <td className="p-2 font-mono text-xs"><Link className="underline" href={`/lab/billing-history?q=${r.bill}&from=2000-01-01`}>{r.bill}</Link></td>
                  <td className="p-2">{r.patient} <span className="text-xs text-muted-foreground">{r.uhid}</span></td>
                  <td className="p-2">{r.user}</td>
                  <td className="p-2">{r.mode}</td>
                  <td className="p-2">{rupees(r.amount)}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">No laboratory collections for these filters.</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
