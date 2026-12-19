"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { STAGE_LABEL, type Stage } from "@/lib/lab/workflow"
import { dateTime, inRange, istDay, unique, type OpRow } from "@/components/lab/operations/shared"
import { DateRange, Picker } from "@/components/lab/operations/ui"
import { td, th } from "@/components/lab/operations/styles"

const COLUMNS: [string, (r: OpRow) => string][] = [
  ["Order No", (r) => r.orderNo],
  ["Accession No", (r) => r.sampleId],
  ["Bill Date", (r) => dateTime(r.createdAt)],
  ["Patient ID", (r) => r.uhid],
  ["Patient Name", (r) => r.name],
  ["Age", (r) => r.age],
  ["Gender", (r) => r.gender],
  ["Mobile", (r) => r.phone],
  ["Patient Type", (r) => r.patientType],
  ["Organisation", (r) => r.organisation],
  ["Referrer", (r) => r.referrer],
  ["Branch", (r) => r.branch],
  ["Test", (r) => r.test],
  ["Department", (r) => r.department],
  ["Sample Type", (r) => r.sampleType],
  ["Status", (r) => STAGE_LABEL[r.stage as Stage] ?? r.stage],
  ["Emergency", (r) => (r.emergency ? "Yes" : "No")],
  ["Critical", (r) => (r.critical ? "Yes" : "No")],
  ["Outsourced", (r) => (r.outsourced ? "Yes" : "No")],
  ["Instrument", (r) => r.instrument],
  ["Assigned To", (r) => r.assignedTo],
  ["Collected", (r) => dateTime(r.collectedAt)],
  ["Received", (r) => dateTime(r.receivedAt)],
  ["Completed", (r) => dateTime(r.completedAt)],
  ["Signed", (r) => dateTime(r.signedAt)],
  ["Dispatched", (r) => dateTime(r.dispatchedAt)],
]
const PATIENT = ["Patient ID", "Patient Name", "Age", "Gender", "Mobile", "Patient Type"]
const ORDER = ["Order No", "Accession No", "Bill Date", "Organisation", "Referrer", "Branch"]
const TIMES = ["Collected", "Received", "Completed", "Signed", "Dispatched"]
// any column not listed above is about the test itself, so a new column can never go missing from the picker
const GROUPS: [string, string[]][] = [
  ["Patient", PATIENT],
  ["Order", ORDER],
  ["Test", COLUMNS.map(([n]) => n).filter((n) => ![...PATIENT, ...ORDER, ...TIMES].includes(n))],
  ["Timeline", TIMES],
]
const DEFAULT = ["Order No", "Accession No", "Bill Date", "Patient ID", "Patient Name", "Test", "Department", "Status"]

export function ExportView({ rows }: { rows: OpRow[] }) {
  const [from, setFrom] = useState(() => istDay(new Date(Date.now() - 30 * 86_400_000)))
  const [to, setTo] = useState(() => istDay(new Date()))
  const [dept, setDept] = useState("")
  const [stage, setStage] = useState("")
  const [org, setOrg] = useState("")
  const [cols, setCols] = useState(DEFAULT)
  const shown = rows.filter((r) => inRange(r.createdAt, from, to) && (!dept || r.department === dept) && (!stage || r.stage === stage) && (!org || r.organisation === org))
  const chosen = COLUMNS.filter(([name]) => cols.includes(name))
  const data = shown.map((r) => chosen.map(([, get]) => get(r)))

  return (
    <div className="space-y-3">
      <div className="lab-toolbar flex flex-wrap items-center gap-2">
        <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
        <Picker label="All Departments" value={dept} onChange={setDept} options={unique(rows.map((r) => r.department))} />
        <Picker label="All Statuses" value={stage} onChange={setStage} options={Object.entries(STAGE_LABEL)} />
        <Picker label="All Organizations" value={org} onChange={setOrg} options={unique(rows.map((r) => r.organisation))} />
      </div>
      <Card>
        <CardContent className="space-y-2">
          <div className="flex items-center gap-2">
            <p className="mr-auto text-sm font-medium">Columns</p>
            <Button size="sm" variant="ghost" onClick={() => setCols(COLUMNS.map(([n]) => n))}>Select all</Button>
            <Button size="sm" variant="ghost" onClick={() => setCols(DEFAULT)}>Reset</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {GROUPS.map(([group, names]) => (
              <fieldset key={group} className="rounded-lg border p-3">
                <legend className="px-1 text-xs font-bold text-primary">{group}</legend>
                <div className="grid grid-cols-2 gap-1.5 text-sm">
                  {names.map((name) => (
                    <label key={name} className="flex items-center gap-1.5">
                      <input type="checkbox" checked={cols.includes(name)} onChange={(e) => setCols(e.target.checked ? [...cols, name] : cols.filter((c) => c !== name))} /> {name}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </CardContent>
      </Card>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Rows: {shown.length}</p>
        {chosen.length > 0 && shown.length > 0 ? (
          <ExportCsvButton name={`lab-operations-${from}-to-${to}.csv`} rows={[chosen.map(([n]) => n), ...data]} />
        ) : (
          <p className="text-sm text-muted-foreground">Pick columns and a date range with data to export.</p>
        )}
      </div>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b"><tr>{chosen.map(([n]) => <th key={n} className={th}>{n}</th>)}</tr></thead>
            <tbody className="divide-y">
              {data.slice(0, 100).map((row, i) => <tr key={shown[i].id}>{row.map((c, j) => <td key={j} className={td}>{c}</td>)}</tr>)}
            </tbody>
          </table>
          {data.length > 100 && <p className="pt-2 text-xs text-muted-foreground">Preview shows the first 100 rows; the export has all {data.length}.</p>}
          {data.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No tests billed in this range.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
