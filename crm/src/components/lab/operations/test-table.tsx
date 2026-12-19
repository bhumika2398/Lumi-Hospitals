"use client"

import { useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { sampleAction, type SampleAction } from "@/actions/lab-flow"
import { STAGE_LABEL, type Stage } from "@/lib/lab/workflow"
import { dateTime, inRange, matches, printTable, unique, type OpRow } from "@/components/lab/operations/shared"
import { DateRange, Flags, Picker, SEARCH_HINT, TatBadge, useRun } from "@/components/lab/operations/ui"
import { td, th } from "@/components/lab/operations/styles"

const STEPS: [string, (r: OpRow) => string | null][] = [
  ["Billed", (r) => r.createdAt],
  ["Collected", (r) => r.collectedAt],
  ["Received", (r) => r.receivedAt],
  ["Completed", (r) => r.completedAt],
  ["Signed", (r) => r.signedAt],
  ["Dispatched", (r) => r.dispatchedAt],
]
const FLAGS: Record<string, (r: OpRow) => boolean> = {
  Emergency: (r) => r.emergency,
  Critical: (r) => r.critical,
  Outsourced: (r) => r.outsourced,
  Rerun: (r) => !!r.rerun,
  "TAT exceeded": (r) => (r.tatLeft ?? 0) < 0,
  "Payment due": (r) => r.due > 0,
}
const FILTERS: [string, string, (r: OpRow) => string][] = [
  ["dept", "All Departments", (r) => r.department],
  ["test", "All Tests", (r) => r.test],
  ["sample", "All Sample Types", (r) => r.sampleType],
  ["type", "Patient Type", (r) => r.patientType],
  ["gender", "All Genders", (r) => r.gender],
  ["org", "All Organizations", (r) => r.organisation],
  ["referrer", "All Referrers", (r) => r.referrer],
  ["branch", "All Branches", (r) => r.branch],
  ["instrument", "All Instruments", (r) => r.instrument],
  ["assigned", "Assigned to anyone", (r) => r.assignedTo],
]

/** Test status (with stage timeline) and advanced search (all filters combined). */
export function TestTable({ rows, advanced }: { rows: OpRow[]; advanced: boolean }) {
  const { pending, run } = useRun()
  const [q, setQ] = useState("")
  const [stage, setStage] = useState("")
  const [flag, setFlag] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [values, setValues] = useState<Record<string, string>>({})
  const filters = advanced ? FILTERS : FILTERS.slice(0, 1)
  const shown = rows.filter(
    (r) =>
      matches(r, q) &&
      (!stage || r.stage === stage) &&
      (!flag || FLAGS[flag](r)) &&
      inRange(r.createdAt, from, to) &&
      filters.every(([key, , get]) => !values[key] || get(r) === values[key]),
  )
  const head = ["Accession No", "Order No", "Patient ID", "Patient", "Test", "Department", "Status", ...STEPS.map(([s]) => s)]
  const table = shown.map((r) => [r.sampleId, r.orderNo, r.uhid, r.name, r.test, r.department, STAGE_LABEL[r.stage as Stage] ?? r.stage, ...STEPS.map(([, get]) => dateTime(get(r)))])
  const act = (r: OpRow, action: SampleAction, done: string, ask?: string) => {
    if (ask && !window.confirm(ask)) return
    run(() => sampleAction([r.id], action), done)
  }
  const clear = () => {
    setQ("")
    setStage("")
    setFlag("")
    setFrom("")
    setTo("")
    setValues({})
  }

  return (
    <div className="space-y-3">
      <div className="lab-toolbar space-y-2">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={SEARCH_HINT} aria-label="Search" />
      <div className={advanced ? "grid grid-cols-2 items-center gap-2 md:grid-cols-3 xl:grid-cols-5 [&>select]:w-full" : "flex flex-wrap items-center gap-2"}>
        {filters.map(([key, label, get]) => (
          <Picker key={key} label={label} value={values[key] ?? ""} onChange={(v) => setValues({ ...values, [key]: v })} options={unique(rows.map(get))} />
        ))}
        <Picker label="All Statuses" value={stage} onChange={setStage} options={Object.entries(STAGE_LABEL)} />
        <Picker label="Any flag" value={flag} onChange={setFlag} options={Object.keys(FLAGS)} />
        <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
        <Button size="sm" variant="ghost" onClick={clear}>Clear all</Button>
      </div>
      </div>
      <div className="flex items-center gap-2">
        <p className="mr-auto text-sm font-medium">Rows: {shown.length}</p>
        <Button size="sm" variant="outline" onClick={() => printTable(advanced ? "Search results" : "Test status", head, table) || toast.error("Allow pop-ups to print")}>Print</Button>
        <ExportCsvButton rows={[head, ...table]} name={advanced ? "lab-search.csv" : "test-status.csv"} />
      </div>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b"><tr>{["Accession No", "Patient Details", "Test", "Status", ...(advanced ? ["Action"] : ["Progress"])].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {shown.slice(0, 300).map((r) => (
                <tr key={r.id}>
                  <td className={`${td} font-mono text-xs`}>
                    <Link href={`/lab/sample-tracking?id=${r.sampleId}`} className="hover:underline">{r.sampleId}</Link>
                    <span className="block text-muted-foreground">{r.orderNo}</span>
                  </td>
                  <td className={td}>
                    <Link href={`/lab/patient/${r.patientId}`} className="font-medium hover:underline">{r.name}</Link>
                    <span className="block text-xs font-medium text-foreground/80">{r.uhid} · {r.age} {r.gender}</span>
                  </td>
                  <td className={td}>
                    <Link href={`/lab/test/${r.id}`} className="hover:underline">{r.test}</Link>
                    <span className="block text-xs font-medium text-foreground/80">{r.department}</span>
                    <Flags r={r} />
                  </td>
                  <td className={td}>
                    <span className="font-medium">{STAGE_LABEL[r.stage as Stage] ?? r.stage}</span>
                    {r.tatLeft !== null && <span className="mt-1 block whitespace-nowrap"><TatBadge min={r.tatLeft} /></span>}
                    {!advanced && (
                    <div className="flex flex-wrap mt-1 gap-1">
                      {r.stage === "SIGNED" && <Button size="sm" disabled={pending} onClick={() => act(r, "dispatch", "Dispatched")}>Dispatch</Button>}
                      {(r.stage === "PARTIAL" || r.stage === "COMPLETED") && <Button size="sm" variant="outline" disabled={pending} onClick={() => act(r, "rerun", "Sent for rerun", "Send this test for a rerun?")}>Rerun</Button>}
                      <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/lab/test/${r.id}`}>Open</Link>} />
                    </div>
                    )}
                  </td>
                  {!advanced && (
                    <td className={td}>
                      <ol className="grid min-w-64 grid-cols-3 gap-1">
                        {STEPS.map(([label, get]) => {
                          const at = get(r) ? dateTime(get(r)).split(", ") : null
                          return (
                            <li key={label} className={`rounded-md border px-1.5 py-1 text-xs leading-tight ${at ? "border-primary/40 bg-primary/5" : "border-dashed text-muted-foreground"}`}>
                              <span className="block font-bold">{label}</span>
                              <span className="block whitespace-nowrap">{at ? at.slice(1).join(", ") : "—"}</span>
                              {at && <span className="block whitespace-nowrap text-muted-foreground">{at[0].replace(/ \d{4}$/, "")}</span>}
                            </li>
                          )
                        })}
                      </ol>
                    </td>
                  )}
                  {advanced && (
                    <td className={td}>
                      <div className="flex flex-wrap justify-end gap-1">
                        {r.stage === "SIGNED" && <Button size="sm" disabled={pending} onClick={() => act(r, "dispatch", "Dispatched")}>Dispatch</Button>}
                        {(r.stage === "PARTIAL" || r.stage === "COMPLETED") && <Button size="sm" variant="outline" disabled={pending} onClick={() => act(r, "rerun", "Sent for rerun", "Send this test for a rerun?")}>Rerun</Button>}
                        <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/lab/test/${r.id}`}>Open</Link>} />
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length > 300 && <p className="pt-2 text-xs font-medium text-foreground/80">Showing the first 300; narrow the filters. Print and Export include all rows.</p>}
          {shown.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No tests match.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
