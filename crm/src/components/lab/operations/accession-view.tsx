"use client"

import { PATIENT_TYPES } from "@/components/lab/registration/shared"
import { TestChips } from "@/components/lab/test-chips"
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { MoreVertical, ScanLine, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { sampleAction, type SampleAction } from "@/actions/lab-flow"
import { findSample, type FoundSample } from "@/actions/lab-ops"
import { code128Svg } from "@/lib/barcode"
import { STAGE_LABEL, type Stage } from "@/lib/lab/workflow"
import { dateTime, groupBy, inRange, matches, printTable, unique, type OpRow } from "@/components/lab/operations/shared"
import { DateRange, Flags, Picker, SEARCH_HINT, useRun } from "@/components/lab/operations/ui"
import { td, th } from "@/components/lab/operations/styles"

export type AccessionTab = "pending" | "collection" | "accessed" | "rejected"
const STAGES: Record<AccessionTab, string[]> = {
  pending: ["BOOKED", "COLLECTED"],
  collection: ["BOOKED"],
  accessed: ["ACCESSIONED", "PARTIAL", "COMPLETED", "SIGNED", "DISPATCHED"],
  rejected: ["REJECTED"],
}
const VIEWS = ["Bill Wise", "Sample Wise", "Emergency", "Recollection Required"] as const

import { labelSampleIds } from "@/lib/lab/tubes"
const labelUrl = (ids: string[]) => `/api/sample-label?ids=${ids.slice(0, 100).join(",")}`

const latest = (g: OpRow[]) => Math.max(...g.map((r) => new Date(r.receivedAt ?? r.createdAt).getTime()))
type Label = { ids: string[]; sampleId: string; uhid: string; name: string; ageSex: string; at: string }
const labelsFor = (rows: OpRow[]): Label[] => {
  const ids = labelSampleIds(rows)
  return groupBy(rows.filter((r) => ids.includes(r.sampleId)), (r) => r.sampleId).map(([sampleId, g]) => ({ ids: g.map((r) => r.id), sampleId, uhid: g[0].uhid, name: g[0].name, ageSex: `${g[0].gender}/${g[0].age}`, at: dateTime(new Date()) }))
}

const Barcode = ({ value }: { value: string }) => (
  <span className="block h-8 w-40 bg-white [&>svg]:size-full" role="img" aria-label={`Barcode ${value}`} dangerouslySetInnerHTML={{ __html: code128Svg(value) }} />
)

export function AccessionView({ rows, tab, head }: { rows: OpRow[]; tab: AccessionTab; head: boolean }) {
  const router = useRouter()
  const { pending, run } = useRun()
  const [q, setQ] = useState("")
  const [dept, setDept] = useState("")
  const [branch, setBranch] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [view, setView] = useState<(typeof VIEWS)[number]>("Bill Wise")
  const [open, setOpen] = useState(false)
  const [org, setOrg] = useState("")
  const [sampleType, setSampleType] = useState("")
  const [patientType, setPatientType] = useState("")
  const [picked, setPicked] = useState<string[]>([])
  const [scan, setScan] = useState(false)
  const [code, setCode] = useState("")
  const [mode, setMode] = useState<"collect" | "receive">("collect")
  const [log, setLog] = useState<string[]>([])
  const [found, setFound] = useState<FoundSample | null>(null)
  const [labels, setLabels] = useState<Label[]>([])

  const stages = view === "Recollection Required" ? ["REJECTED"] : STAGES[tab]
  const shown = rows.filter(
    (r) =>
      stages.includes(r.stage) &&
      (view !== "Emergency" || r.emergency) &&
      matches(r, q) &&
      (!dept || r.department === dept) &&
      (!branch || r.branch === branch) &&
      (!org || r.organisation === org) &&
      (!sampleType || r.sampleType === sampleType) &&
      (!patientType || r.patientType === patientType) &&
      inRange(r.createdAt, from, to),
  )
  const groups = groupBy(shown, (r) => (view === "Sample Wise" ? r.sampleId : r.orderId))
    .map(([key, g]) => ({ key, g, ids: g.map((r) => r.id) }))
    // newest first, so a sample just received is at the top of Accessed; the waiting lists put emergencies first
    .sort((a, b) => (tab === "accessed" ? 0 : Number(b.g[0].emergency) - Number(a.g[0].emergency)) || latest(b.g) - latest(a.g))
  const selected = groups.filter((x) => picked.includes(x.key)).flatMap((x) => x.ids)
  const target = selected.length ? selected : groups.flatMap((x) => x.ids)
  const targetRows = shown.filter((r) => target.includes(r.id))

  /** Collects, then shows each tube label so the patient ID can be checked before printing. */
  const collect = (rows: OpRow[]) =>
    run(() => sampleAction(rows.map((r) => r.id), "collect"), "Collected", (ok) => ok && setLabels(labelsFor(rows)))
  /** Receives and opens the labels. The window is opened first so it is not blocked. */
  const andPrint = (ids: string[]) => {
    const w = window.open("", "_blank")
    run(() => sampleAction(ids, "receive"), "Received", (ok) => {
      if (!w) return toast.error("Allow pop-ups to print the labels")
      if (ok) {
        w.location.href = labelUrl(ids)
        // the received samples now live under Accessed, where the values are entered
        router.push("/lab/accession?tab=accessed")
      } else w.close()
    })
  }
  const act = (ids: string[], action: SampleAction, done: string, ask?: string) => {
    const reason = ask ? window.prompt(ask) : undefined
    if (reason === null) return
    run(() => sampleAction(ids, action, reason), done, (ok) => { if (ok && action === "receive") router.push("/lab/accession?tab=accessed") })
  }
  const print = (ids: string[]) => (ids.length ? window.open(labelUrl(ids), "_blank") : toast.error("No samples to print"))
  const workList = () =>
    printTable(
      "Accession work list",
      ["Accession No", "Organization", "Patient", "Tests", "Department", "Sample Type", "Bill Date", "Status"],
      groups.map(({ g }) => [
        unique(g.map((r) => r.sampleId)).join(", "),
        g[0].organisation,
        `${g[0].name} (${g[0].uhid}, ${g[0].age} ${g[0].gender})`,
        g.map((r) => r.test).join(", "),
        unique(g.map((r) => r.department)).join(", "),
        unique(g.map((r) => r.sampleType)).join(", "),
        dateTime(g[0].createdAt),
        STAGE_LABEL[g[0].stage as Stage],
      ]),
    ) || toast.error("Allow pop-ups to print")

  const submitScan = (e: React.FormEvent) => {
    e.preventDefault()
    const value = code.trim()
    setCode("")
    setFound(null)
    run(async () => {
      const res = await findSample(value)
      if (res.found) setFound(res.found)
      return { error: res.error }
    })
  }
  const confirmScan = (f: FoundSample) =>
    run(() => sampleAction(f.ids, mode), mode === "collect" ? "Collected" : "Received", (ok) => {
      setLog((l) => [`${ok ? (mode === "collect" ? "Collected" : "Received") : "Not updated"}: ${f.sampleId} · ${f.name} (${f.uhid}) · ${f.tests}`, ...l].slice(0, 20))
      if (!ok) return
      setFound(null)
      if (mode === "collect") {
        setScan(false)
        setLabels([{ ...f, at: dateTime(new Date()) }])
      }
    })

  const clear = () => {
    setOrg("")
    setSampleType("")
    setPatientType("")
    setDept("")
    setBranch("")
    setFrom("")
    setTo("")
    setQ("")
  }

  return (
    <div className="space-y-3">
      <div className="lab-toolbar space-y-2">
      <div className="relative">
        <Search className="absolute top-2 left-2.5 size-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={SEARCH_HINT} className="pl-8" aria-label="Search" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Picker label="All Departments" value={dept} onChange={setDept} options={unique(rows.map((r) => r.department))} />
        <Picker label="All Branches" value={branch} onChange={setBranch} options={unique(rows.map((r) => r.branch))} />
        <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
        <Button size="sm" variant="outline" onClick={() => setOpen(!open)}>{open ? "Close Filters" : "Open Filters"}</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t pt-2">
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => {
            const ids = targetRows.filter((r) => r.stage === "REJECTED").map((r) => r.id)
            if (!ids.length) return toast.error("Select rejected samples (see Recollection Required)")
            act(ids, "recollect", "Sent back for collection")
          }}
        >
          Redraw/Recollect Sample
        </Button>
        <Button size="sm" variant="outline" onClick={workList}>Work List</Button>
        <Button size="sm" variant="outline" onClick={() => setScan(true)}><ScanLine /> Scan Mode</Button>
        {head && (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => {
              const ids = targetRows.filter((r) => r.stage === "BOOKED" || r.stage === "COLLECTED").map((r) => r.id).slice(0, 100)
              if (!ids.length) return toast.error("Nothing is waiting to be received")
              if (window.confirm(`Receive ${ids.length} test(s) and print labels?`)) andPrint(ids)
            }}
          >
            Receive and Print All
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => print(target)}>Print All</Button>
      </div>
      </div>
      {open && (
        <div className="flex flex-wrap gap-2 rounded-lg border p-2">
          <Picker label="All Organizations" value={org} onChange={setOrg} options={unique(rows.map((r) => r.organisation))} />
          <Picker label="All Sample Types" value={sampleType} onChange={setSampleType} options={unique(rows.map((r) => r.sampleType))} />
          <Picker label="Patient Type" value={patientType} onChange={setPatientType} options={PATIENT_TYPES} />
          <Button size="sm" variant="ghost" onClick={clear}>Clear all</Button>
        </div>
      )}
      <div className="flex flex-wrap gap-4 border-b">
        {VIEWS.map((v) => (
          <button key={v} type="button" onClick={() => { setView(v); setPicked([]) }} className={`-mb-px border-b-2 px-1 pb-1.5 text-sm ${v === view ? "border-primary font-medium" : "border-transparent text-muted-foreground"}`}>
            {v}
          </button>
        ))}
      </div>
      <p className="text-sm font-medium">Rows: {groups.length}{selected.length > 0 && ` · ${selected.length} test(s) selected`}</p>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b">
              <tr>
                <th className={th}><input type="checkbox" aria-label="Select all" checked={groups.length > 0 && groups.every((x) => picked.includes(x.key))} onChange={(e) => setPicked(e.target.checked ? groups.map((x) => x.key) : [])} /></th>
                {["Sample ID / Patient ID", "Patient / Organisation", "Tests", "Department / Sample", "Bill Date", "Actions"].map((h) => <th key={h} className={th}>{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y">
              {groups.map(({ key, g, ids }) => {
                const r = g[0]
                const booked = g.filter((x) => x.stage === "BOOKED").map((x) => x.id)
                const waiting = g.filter((x) => x.stage === "BOOKED" || x.stage === "COLLECTED").map((x) => x.id)
                const rejectable = g.filter((x) => x.stage === "COLLECTED" || x.stage === "ACCESSIONED").map((x) => x.id)
                const rejected = g.filter((x) => x.stage === "REJECTED").map((x) => x.id)
                return (
                  <tr key={key}>
                    <td className={td}><input type="checkbox" aria-label={`Select ${r.sampleId}`} checked={picked.includes(key)} onChange={(e) => setPicked(e.target.checked ? [...picked, key] : picked.filter((k) => k !== key))} /></td>
                    <td className={`${td} font-mono font-bold`}>
                      {unique(g.map((x) => x.sampleId)).map((id) => (
                        <span key={id} className="mb-1 block">
                          <Barcode value={id} />
                          {id}
                        </span>
                      ))}
                      <span className="block whitespace-nowrap font-semibold text-primary">{r.uhid}</span>
                    </td>
                    <td className={td}>
                      <Link href={`/lab/patient/${r.patientId}`} className="font-medium hover:underline">{r.name}</Link>
                      <span className="block text-xs font-medium text-foreground/80">{r.gender} - {r.age}</span>
                      <span className="block text-xs font-medium text-foreground/80">{r.organisation}</span>
                      <Flags r={{ emergency: r.emergency, critical: g.some((x) => x.critical), rerun: null, outsourced: g.some((x) => x.outsourced) }} />
                    </td>
                    <td className={td}>
                      <TestChips items={g.map((x) => ({
                        name: x.test,
                        href: `/lab/test/${x.id}`,
                        note: x.stage === "REJECTED" ? `Rejected: ${x.rejectReason}` : tab === "accessed" ? STAGE_LABEL[x.stage as Stage] : undefined,
                      }))} />
                      <Link href={`/lab/order/${r.orderId}`} className="mt-1 inline-block text-xs font-bold text-primary underline">Open all tests of this bill</Link>
                    </td>
                    <td className={td}>
                      {unique(g.map((x) => x.department)).join(", ")}
                      <span className="block text-xs text-muted-foreground">{unique(g.map((x) => x.sampleType)).join(", ")}</span>
                    </td>
                    <td className={`${td} text-xs`}>{dateTime(r.createdAt)}</td>
                    <td className={td}>
                      <div className="flex items-center justify-end gap-1">
                        {booked.length > 0 ? (
                          <Button size="sm" disabled={pending} onClick={() => collect(g.filter((x) => x.stage === "BOOKED"))}>Collect and Print</Button>
                        ) : head && waiting.length > 0 ? (
                          <Button size="sm" disabled={pending} onClick={() => andPrint(waiting)}>Receive and Print</Button>
                        ) : rejected.length > 0 ? (
                          <Button size="sm" disabled={pending} onClick={() => act(rejected, "recollect", "Sent back for collection")}>Recollect</Button>
                        ) : tab === "accessed" ? (
                          <Button size="sm" nativeButton={false} render={<Link href={`/lab/order/${r.orderId}`}>{g.every((x) => ["SIGNED", "DISPATCHED"].includes(x.stage)) ? "Open" : "Enter values"}</Link>} />
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => print(ids)}>Print</Button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label="More actions" />}>
                            <MoreVertical />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-52">
                            {head && waiting.length > 0 && <DropdownMenuItem onClick={() => act(waiting, "receive", "Received")}>Receive</DropdownMenuItem>}
                            {head && booked.length > 0 && <DropdownMenuItem onClick={() => andPrint(waiting)}>Receive and Print</DropdownMenuItem>}
                            {head && rejectable.length > 0 && <DropdownMenuItem variant="destructive" onClick={() => act(rejectable, "reject", "Sample rejected", "Why is the sample rejected?")}>Reject</DropdownMenuItem>}
                            {rejected.length > 0 && <DropdownMenuItem onClick={() => act(rejected, "recollect", "Sent back for collection")}>Recollect</DropdownMenuItem>}
                            <DropdownMenuItem onClick={() => print(ids)}>Print sample label</DropdownMenuItem>
                            {r.billId && <DropdownMenuItem onClick={() => window.open(`/api/pdf/bill/${r.billId}`, "_blank")}>Print bill</DropdownMenuItem>}
                            <DropdownMenuItem onClick={() => router.push(`/lab/patient/${r.patientId}`)}>Open patient</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => router.push(`/lab/sample-tracking?id=${r.sampleId}`)}>Track sample</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => act(ids, "outsource", "Outsource status changed")}>Toggle outsourced</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => act(ids, "critical", "Critical flag changed")}>Toggle critical</DropdownMenuItem>
                            <DropdownMenuItem variant="destructive" onClick={() => act(ids, "cancel", "Cancelled", "Reason for cancelling these tests?")}>Cancel tests</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {groups.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No samples here.</p>}
        </CardContent>
      </Card>

      <Dialog open={scan} onOpenChange={(o) => { setScan(o); setFound(null) }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Scan Mode</DialogTitle></DialogHeader>
          <div className="flex gap-4">
            <label className="flex items-center gap-1.5"><input type="radio" checked={mode === "collect"} onChange={() => setMode("collect")} /> Collect</label>
            {head && <label className="flex items-center gap-1.5"><input type="radio" checked={mode === "receive"} onChange={() => setMode("receive")} /> Receive</label>}
          </div>
          <form onSubmit={submitScan} className="flex gap-2">
            <Input autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder="Scan sample ID" aria-label="Sample ID" />
            <Button type="submit" disabled={pending || !code.trim()}>Find</Button>
          </form>
          {found && (
            <div className="space-y-1 rounded-lg border-2 border-primary p-3 text-foreground">
              <p className="text-lg font-bold">{found.name} <span className="text-sm font-semibold">({found.ageSex})</span></p>
              <p className="font-semibold">Patient ID: <span className="font-mono">{found.uhid}</span></p>
              <p className="font-semibold">Sample ID: <span className="font-mono">{found.sampleId}</span></p>
              <p className="text-sm font-medium">{found.tests}</p>
              <Button className="w-full" disabled={pending} onClick={() => confirmScan(found)}>Confirm {mode === "collect" ? "collection" : "receipt"}</Button>
            </div>
          )}
          <ul className="max-h-60 space-y-1 overflow-y-auto text-xs font-medium">
            {log.map((l, i) => <li key={i}>{l}</li>)}
          </ul>
        </DialogContent>
      </Dialog>

      <Dialog open={labels.length > 0} onOpenChange={(o) => !o && setLabels([])}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader><DialogTitle>Check the tube label</DialogTitle></DialogHeader>
          {labels.map((l) => (
            <div key={l.sampleId} className="space-y-2">
              <div className="rounded-lg border-2 border-black bg-white p-3 font-semibold text-black">
                <span className="block h-14 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: code128Svg(l.sampleId) }} />
                <p className="font-mono text-base font-bold">{l.sampleId} ({l.uhid})</p>
                <p className="text-sm">{l.at}</p>
                <p className="text-sm">{l.name} ({l.ageSex})</p>
              </div>
              <p className="rounded bg-green-700 px-2 py-1 text-sm font-semibold text-white">Sample ID {l.sampleId} is matched to Patient ID {l.uhid} ({l.name})</p>
            </div>
          ))}
          <Button onClick={() => print(labels.flatMap((l) => l.ids))}>Print label</Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}
