"use client"

import { TestChips } from "@/components/lab/test-chips"
import { useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { sampleAction } from "@/actions/lab-flow"
import { dateTime, dayLabel, groupBy, inRange, istDay, matches, printTable, unique, type OpRow } from "@/components/lab/operations/shared"
import { DateRange, Flags, Picker, SEARCH_HINT, useRun } from "@/components/lab/operations/ui"
import { td, th } from "@/components/lab/operations/styles"

const reportUrl = (ids: string[], letterhead: boolean, download = false) => `/api/lab-report?ids=${ids.slice(0, 40).join(",")}&letterhead=${letterhead ? 1 : 0}${download ? "&download=1" : ""}`

/** `rows` are all tests; only dispatched ones are listed, the rest count towards "x of y". */
export function ArchivesView({ rows, initialOrder }: { rows: OpRow[]; initialOrder: string }) {
  const { pending, run } = useRun()
  const [order, setOrder] = useState(initialOrder)
  const [q, setQ] = useState("")
  const [dept, setDept] = useState("")
  const [printed, setPrinted] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [picked, setPicked] = useState<string[]>([])
  const [testId, setTestId] = useState("")
  const [letterhead, setLetterhead] = useState(true)

  const shown = rows.filter(
    (r) =>
      r.stage === "DISPATCHED" &&
      matches(r, q) &&
      (!dept || r.department === dept) &&
      (!printed || (printed === "yes") === !!r.printedAt) &&
      inRange(r.dispatchedAt ?? r.createdAt, from, to),
  )
  const orders = groupBy(shown, (r) => r.orderId)
  const current = orders.find(([id]) => id === order)?.[1]
  const review = (id: string) => {
    setOrder(id)
    setTestId("")
  }
  const markPrinted = (ids: string[]) => {
    if (!ids.length) return toast.error("Select reports first")
    run(() => sampleAction(ids, "printed"), "Marked as print done")
  }
  const toggle = (ids: string[], on: boolean) => setPicked(on ? [...new Set([...picked, ...ids])] : picked.filter((id) => !ids.includes(id)))
  const letterheadToggle = (
    <label className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm">
      <input type="checkbox" checked={letterhead} onChange={(e) => setLetterhead(e.target.checked)} /> With Letterhead
    </label>
  )

  const filters = (
    <div className="flex flex-wrap items-center gap-2">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={SEARCH_HINT} className="min-w-64 flex-1" aria-label="Search" />
      <Picker label="All Departments" value={dept} onChange={setDept} options={unique(rows.map((r) => r.department))} />
      <Picker label="Print: all" value={printed} onChange={setPrinted} options={[["no", "Not printed"], ["yes", "Print done"]]} />
      <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
    </div>
  )

  if (current) {
    const r = current[0]
    const one = current.find((x) => x.id === testId)
    const view = one ? [one] : current
    const ids = view.map((x) => x.id)
    const total = rows.filter((x) => x.orderId === r.orderId && x.stage !== "CANCELLED").length
    const info: [string, string][] = [
      ["Patient", `${r.name} (${r.gender} - ${r.age})`],
      ["Patient ID", r.uhid],
      ["Mobile", r.phone],
      ["Accession Date", dateTime(r.receivedAt)],
      ["Bill Date", dateTime(r.createdAt)],
      ["Billed by", r.createdByName],
      ["Sample ID", unique(current.map((x) => x.sampleId)).join(", ")],
      ["Order No", r.orderNo],
      ["Organisation", r.organisation],
      ["Referral", r.referrer],
      ["Dispatched", dateTime(r.dispatchedAt)],
      ["Print", view.every((x) => x.printedAt) ? `Done ${dateTime(view[0].printedAt)}` : "Pending"],
    ]
    return (
      <div className="space-y-3">
        <Button size="sm" variant="outline" onClick={() => setOrder("")}>Back</Button>
        {filters}
        <div className="grid gap-3 lg:grid-cols-[15rem_1fr]">
          <Card>
            <CardContent className="max-h-[80vh] space-y-2 overflow-y-auto">
              <p className="font-medium">Order Queue</p>
              <p className="text-xs font-medium text-foreground/80">Select Order to Review</p>
              {orders.map(([id, g]) => (
                <div key={id} className={`rounded-md border p-2 text-sm ${id === order ? "border-primary" : ""}`}>
                  <button type="button" className="flex w-full items-center justify-between gap-1 text-left" onClick={() => review(id)}>
                    <span>
                      Order ID: {g[0].orderNo} ({g.length})
                      <span className="block text-xs font-medium text-foreground/80">{g[0].name}</span>
                    </span>
                    {g[0].due > 0 && <Badge variant="destructive">Due</Badge>}
                  </button>
                  {id === order &&
                    g.map((x) => (
                      <button key={x.id} type="button" onClick={() => setTestId(testId === x.id ? "" : x.id)} className={`mt-1 block w-full rounded px-2 py-1 text-left hover:bg-muted ${testId === x.id ? "bg-muted" : ""}`}>
                        {x.test}
                        <span className="block text-xs font-medium text-foreground/80">{dayLabel(x.dispatchedAt ?? x.createdAt)}</span>
                      </button>
                    ))}
                </div>
              ))}
            </CardContent>
          </Card>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">Final Report</p>
                <p className="text-sm font-medium text-foreground/80">You are viewing {view.length} dispatched out of {total} tests for Order ID: {r.orderNo}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/lab/patient/${r.patientId}`}>Trends</Link>} />
                <Button size="sm" disabled={pending} onClick={() => markPrinted(ids)}>Mark as Print Done</Button>
                {letterheadToggle}
                <Button size="sm" variant="outline" nativeButton={false} render={<a href={reportUrl(ids, letterhead, true)}>Download</a>} />
                {r.billId && <Button size="sm" variant="outline" nativeButton={false} render={<a href={`/api/pdf/bill/${r.billId}`} target="_blank" rel="noopener noreferrer">{r.due > 0 ? `Bill (Due ₹${r.due.toLocaleString("en-IN")})` : "Bill"}</a>} />}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border p-2 text-xs md:grid-cols-4">
              {info.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <iframe key={reportUrl(ids, letterhead)} src={reportUrl(ids, letterhead)} title="Report" className="h-[75vh] w-full rounded-lg border" />
          </div>
        </div>
      </div>
    )
  }

  const chosen = shown.filter((r) => picked.includes(r.id))
  const head = ["Patient ID", "Patient", "Order No", "Test", "Accession No", "Dispatched", "Print"]
  const table = (chosen.length ? chosen : shown).map((r) => [r.uhid, r.name, r.orderNo, r.test, r.sampleId, dateTime(r.dispatchedAt), r.printedAt ? "Done" : "Pending"])
  return (
    <div className="space-y-3">
      {filters}
      <div className="lab-toolbar flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm font-medium">Rows: {orders.length}{chosen.length > 0 && ` · ${chosen.length} report(s) selected`}</p>
        <Button size="sm" variant="outline" disabled={!orders.length} onClick={() => review(orders[0][0])}>Review order queue</Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            if (!chosen.length) return toast.error("Select reports first")
            if (chosen.length > 40) return toast.error("Print at most 40 reports at a time")
            window.open(reportUrl(chosen.map((r) => r.id), letterhead), "_blank")
          }}
        >
          Print selected
        </Button>
        {letterheadToggle}
        <Button size="sm" disabled={pending} onClick={() => markPrinted(chosen.map((r) => r.id))}>Mark as Print Done</Button>
        <Button size="sm" variant="outline" onClick={() => printTable("Dispatched reports", head, table) || toast.error("Allow pop-ups to print")}>Print list</Button>
        <ExportCsvButton rows={[head, ...table]} name="archives.csv" />
      </div>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b">
              <tr>
                <th className={th}><input type="checkbox" aria-label="Select all" checked={shown.length > 0 && shown.every((r) => picked.includes(r.id))} onChange={(e) => toggle(shown.map((r) => r.id), e.target.checked)} /></th>
                {["Patient ID", "Patient Details", "Tests", "Order ID", "Print"].map((h) => <th key={h} className={th}>{h}</th>)}
              </tr>
            </thead>
            {groupBy(orders, ([, g]) => istDay(g[0].dispatchedAt ?? g[0].createdAt))
              .sort(([a], [b]) => b.localeCompare(a))
              .map(([day, list]) => (
                <tbody key={day} className="divide-y border-b">
                  <tr className="bg-muted/50"><td colSpan={6} className="px-2 py-1.5 font-medium">{dayLabel(day)} ({list.length})</td></tr>
                  {list.map(([id, g]) => {
                    const r = g[0]
                    const ids = g.map((x) => x.id)
                    return (
                      <tr key={id} className="cursor-pointer hover:bg-muted/40" onClick={() => review(id)}>
                        <td className={td} onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r.orderNo}`} checked={ids.every((i) => picked.includes(i))} onChange={(e) => toggle(ids, e.target.checked)} /></td>
                        <td className={`${td} font-mono text-xs`}>#{r.uhid}</td>
                        <td className={td}>
                          <span className="font-semibold">{r.name}</span>
                          <span className="block text-xs font-medium text-foreground/80">{r.age}/- {r.gender}</span>
                          <Flags r={r} />
                        </td>
                        <td className={td}><TestChips items={g.map((x) => x.test)} /></td>
                        <td className={`${td} text-xs`}>{r.orderNo} {r.due > 0 && <Badge variant="destructive">Due</Badge>}</td>
                        <td className={`${td} text-xs`}>{g.every((x) => x.printedAt) ? "Done" : "Pending"}</td>
                      </tr>
                    )
                  })}
                </tbody>
              ))}
          </table>
          {orders.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No dispatched reports. Signed reports are dispatched from Operation / Test Status.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
