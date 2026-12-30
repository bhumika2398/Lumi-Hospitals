"use client"

import { PATIENT_TYPES } from "@/components/lab/registration/shared"
import { TestChips } from "@/components/lab/test-chips"
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ChevronDown, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { assignTests, setInstrument } from "@/actions/lab-ops"
import { submitTests } from "@/actions/lab-report"
import { STAGE_LABEL, type Stage } from "@/lib/lab/workflow"
import { dayLabel, groupBy, inRange, istDay, matches, printTable, unique, type OpRow } from "@/components/lab/operations/shared"
import { DateRange, Flags, Picker, SEARCH_HINT, TatBadge, useRun } from "@/components/lab/operations/ui"
import { selectCls, td, th } from "@/components/lab/operations/styles"

export type WorklistViewKind = "patient" | "test" | "instrument"
const TABS: [WorklistViewKind, string][] = [["patient", "Patients Waiting List"], ["test", "Test-wise Waiting List"], ["instrument", "Instrument-wise"]]
const NONE = "No instrument"

export function WorklistView({ rows, status, view, instruments, me }: { rows: OpRow[]; status: string; view: WorklistViewKind; instruments: string[]; me: string }) {
  const router = useRouter()
  const { pending, run } = useRun()
  const [q, setQ] = useState("")
  const [dept, setDept] = useState("")
  const [open, setOpen] = useState(false)
  const [type, setType] = useState("")
  const [org, setOrg] = useState("")
  const [referrer, setReferrer] = useState("")
  const [assigned, setAssigned] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [picked, setPicked] = useState<string[]>([])
  const [closed, setClosed] = useState<string[]>([])
  const [instrument, setName] = useState("")

  const shown = rows.filter(
    (r) =>
      matches(r, q) &&
      (!dept || r.department === dept) &&
      (!type || r.patientType === type) &&
      (!org || r.organisation === org) &&
      (!referrer || r.referrer === referrer) &&
      (!assigned || (assigned === "-" ? !r.assignedTo : r.assignedTo === assigned)) &&
      inRange(r.createdAt, from, to),
  )
  const selected = shown.filter((r) => picked.includes(r.id))
  const keyOf = (r: OpRow) => (view === "test" ? r.test : view === "instrument" ? r.instrument || NONE : istDay(r.createdAt))
  const sections = groupBy(shown, keyOf).sort(([a], [b]) => (view === "patient" ? b.localeCompare(a) : a.localeCompare(b)))
  const patients = new Set(shown.map((r) => `${r.patientId}|${istDay(r.createdAt)}`)).size
  const toggle = (ids: string[], on: boolean) => setPicked(on ? [...new Set([...picked, ...ids])] : picked.filter((id) => !ids.includes(id)))

  const bulk = (fn: () => Promise<{ error?: string }>, done: string) => {
    if (!selected.length) return toast.error("Select patients or tests first")
    run(fn, done, (ok) => ok && setPicked([]))
  }
  const print = () =>
    printTable(
      "Work list",
      ["Accession No", "Patient ID", "Patient", "Test", "Department", "Status", "Assigned to", "Result"],
      (selected.length ? selected : shown).map((r) => [r.sampleId, r.uhid, `${r.name} (${r.age} ${r.gender})`, r.test, r.department, STAGE_LABEL[r.stage as Stage], r.assignedTo, ""]),
    ) || toast.error("Allow pop-ups to print")

  const clear = () => {
    setType("")
    setOrg("")
    setReferrer("")
    setAssigned("")
    setFrom("")
    setTo("")
    setDept("")
    setQ("")
  }

  return (
    <div className="space-y-3">
      <div className="lab-toolbar flex flex-wrap items-center gap-2">
        <Picker label="All Departments" value={dept} onChange={setDept} options={unique(rows.map((r) => r.department))} />
        <Button size="sm" variant="outline" onClick={() => setOpen(!open)}>{open ? "Close Filters" : "Open Filters"}</Button>
        <Button size="sm" variant="outline" onClick={print}>Work List</Button>
        {selected.length === 0 && <span className="ml-auto text-xs text-muted-foreground">Tick patients to assign them or set an instrument</span>}
      </div>
      {selected.length > 0 && (
        <div className="lab-toolbar flex flex-wrap items-center gap-2 border-primary">
          <span className="mr-auto text-sm font-bold">{selected.length} test(s) selected</span>
        <Button size="sm" disabled={pending} onClick={() => bulk(() => assignTests(selected.map((r) => r.id), true), `Assigned to ${me}`)}>Assign to me</Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk(() => assignTests(selected.map((r) => r.id), false), "Unassigned")}>Unassign</Button>
        <input list="lab-instruments" className={selectCls} value={instrument} onChange={(e) => setName(e.target.value)} placeholder="Instrument name" aria-label="Instrument name" />
        <datalist id="lab-instruments">{instruments.map((i) => <option key={i} value={i} />)}</datalist>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => bulk(() => setInstrument(selected.map((r) => r.id), instrument), instrument ? "Instrument set" : "Instrument removed")}>Set instrument</Button>
        </div>
      )}
      {open && (
        <div className="flex flex-wrap gap-2 rounded-lg border p-2">
          <Picker label="Patient Type" value={type} onChange={setType} options={PATIENT_TYPES} />
          <Picker label="All Organizations" value={org} onChange={setOrg} options={unique(rows.map((r) => r.organisation))} />
          <Picker label="All Referrers" value={referrer} onChange={setReferrer} options={unique(rows.map((r) => r.referrer))} />
          <Picker label="Assigned to anyone" value={assigned} onChange={setAssigned} options={[["-", "Unassigned"], ...unique(rows.map((r) => r.assignedTo)).map((n): [string, string] => [n, n])]} />
          <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
          <Button size="sm" variant="ghost" onClick={clear}>Clear all</Button>
        </div>
      )}
      <div className="flex flex-wrap gap-4 border-b">
        {TABS.map(([key, label]) => (
          <Link key={key} href={`/lab/worklist?status=${status}&view=${key}`} className={`-mb-px border-b-2 px-1 pb-1.5 text-sm ${key === view ? "border-primary font-medium" : "border-transparent text-muted-foreground"}`}>
            {label}
          </Link>
        ))}
      </div>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={SEARCH_HINT} aria-label="Search" />
      <p className="text-sm font-medium">Rows: {view === "patient" ? patients : shown.length}{selected.length > 0 && ` · ${selected.length} test(s) selected`}</p>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b">
              <tr>
                <th className={th}><input type="checkbox" aria-label="Select all" checked={shown.length > 0 && shown.every((r) => picked.includes(r.id))} onChange={(e) => toggle(shown.map((r) => r.id), e.target.checked)} /></th>
                <th className={th}>Patient ID</th>
                <th className={th}>Patient Details</th>
                <th className={th}>Tests</th>
                <th className={th}>{view === "patient" ? "Status" : "Accession No"}</th>
                <th className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            {sections.map(([key, list]) => {
              const isOpen = !closed.includes(key)
              const lines = view === "patient" ? groupBy(list, (r) => r.patientId).map(([, g]) => g) : list.map((r) => [r])
              return (
                <tbody key={key} className="divide-y border-b">
                  <tr className="bg-muted/50">
                    <td colSpan={6} className="px-2 py-1.5">
                      <button type="button" className="flex items-center gap-1 font-medium" onClick={() => setClosed(isOpen ? [...closed, key] : closed.filter((k) => k !== key))}>
                        {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                        {view === "patient" ? dayLabel(list[0].createdAt) : key} ({lines.length})
                      </button>
                    </td>
                  </tr>
                  {isOpen &&
                    lines.map((g) => {
                      const r = g[0]
                      const ids = g.map((x) => x.id)
                      const times = g.map((x) => x.tatLeft).filter((v): v is number => v !== null)
                      const left = times.length ? Math.min(...times) : null
                      const review = g.find((x) => ["ACCESSIONED", "PARTIAL", "COMPLETED"].includes(x.stage)) ?? r
                      const ready = g.filter((x) => x.canSubmit).map((x) => x.id)
                      // several tests of one order: open the whole order (Review all / Sign all / Release all)
                      const wholeOrder = view === "patient" && g.length > 1 && g.every((x) => x.orderId === g[0].orderId)
                      return (
                        <tr key={ids[0]} className="cursor-pointer hover:bg-muted/40" onClick={() => router.push(view === "patient" ? `/lab/patient/${r.patientId}` : `/lab/test/${r.id}`)}>
                          <td className={td} onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" aria-label={`Select ${r.name}`} checked={ids.every((id) => picked.includes(id))} onChange={(e) => toggle(ids, e.target.checked)} />
                          </td>
                          <td className={`${td} font-mono text-xs`}>#{r.uhid}</td>
                          <td className={td}>
                            <Link href={`/lab/patient/${r.patientId}`} onClick={(e) => e.stopPropagation()} className="font-semibold hover:underline">{r.name}</Link>
                            <span className="block text-xs font-medium text-foreground/80">{r.age}/- {r.gender} · {r.patientType}{view !== "patient" && ` · ${dayLabel(r.createdAt)}`}</span>
                            <Flags r={{ emergency: r.emergency, critical: g.some((x) => x.critical), rerun: g.find((x) => x.rerun)?.rerun ?? null, outsourced: g.some((x) => x.outsourced) }} />
                          </td>
                          <td className={td}>
                            <TestChips items={g.map((x) => ({ name: x.test, href: `/lab/test/${x.id}` }))} />
                            {view !== "patient" && <span className="block text-xs font-medium text-foreground/80">{STAGE_LABEL[r.stage as Stage]}</span>}
                            {left !== null && <span className="mt-1 block"><TatBadge min={left} /></span>}
                            {g.some((x) => x.assignedTo) && <span className="block text-xs font-medium text-foreground/80">Assigned: {unique(g.map((x) => x.assignedTo)).join(", ")}</span>}
                          </td>
                          <td className={`${td} text-xs`}>{view === "patient" ? unique(g.map((x) => STAGE_LABEL[x.stage as Stage])).join(", ") : <span className="font-mono">{r.sampleId}</span>}</td>
                          <td className={td} onClick={(e) => e.stopPropagation()}>
                            <div className="flex justify-end gap-1">
                              <Button size="sm" className="bg-blue-700 font-semibold text-white hover:bg-blue-800" nativeButton={false} render={<Link href={wholeOrder ? `/lab/order/${g[0].orderId}` : `/lab/test/${review.id}`}>{wholeOrder ? "Review all" : "Review"}</Link>} />
                              <Button size="sm" className="bg-green-700 font-semibold text-white hover:bg-green-800" disabled={pending || !ready.length} title={ready.length ? undefined : "Enter results first"} onClick={() => run(() => submitTests(ready), "Submitted")}>Submit</Button>
                              <Button size="sm" variant="outline" className="font-semibold" nativeButton={false} render={<Link href={`/lab/patient/${r.patientId}`}>Open</Link>} />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              )
            })}
          </table>
          {shown.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nothing in this list.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
