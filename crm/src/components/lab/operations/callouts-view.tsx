"use client"

import { useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { logCallout } from "@/actions/lab-ops"
import { dateTime, matches, unique, type OpRow } from "@/components/lab/operations/shared"
import { Picker, SEARCH_HINT, useRun } from "@/components/lab/operations/ui"
import { td, th } from "@/components/lab/operations/styles"

export interface Callout {
  row: OpRow
  values: string[]
  calls: { id: string; at: string; detail: string; by: string }[]
}

const nowIst = () => new Date().toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }).slice(0, 16).replace(" ", "T")
const blank = { informedTo: "", role: "", phone: "", at: "", readBack: false, notes: "" }

export function CalloutsView({ items }: { items: Callout[] }) {
  const { pending, run } = useRun()
  const [q, setQ] = useState("")
  const [dept, setDept] = useState("")
  const [status, setStatus] = useState("")
  const [target, setTarget] = useState<OpRow | null>(null)
  const [form, setForm] = useState(blank)
  const shown = items.filter((i) => matches(i.row, q) && (!dept || i.row.department === dept) && (!status || (status === "done") === i.calls.length > 0))
  const set = (patch: Partial<typeof blank>) => setForm((f) => ({ ...f, ...patch }))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={SEARCH_HINT} className="min-w-64 flex-1" aria-label="Search" />
        <Picker label="All Departments" value={dept} onChange={setDept} options={unique(items.map((i) => i.row.department))} />
        <Picker label="All calls" value={status} onChange={setStatus} options={[["pending", "Call pending"], ["done", "Informed"]]} />
        <ExportCsvButton
          name="critical-callouts.csv"
          rows={[
            ["Patient ID", "Patient", "Test", "Critical values", "Call time", "Details", "Logged by"],
            ...shown.flatMap((i) => (i.calls.length ? i.calls : [null]).map((c) => [i.row.uhid, i.row.name, i.row.test, i.values.join("; "), c ? dateTime(c.at) : "", c?.detail ?? "Call pending", c?.by ?? ""])),
          ]}
        />
      </div>
      <p className="text-sm font-medium">Rows: {shown.length} · Call pending: {shown.filter((i) => !i.calls.length).length}</p>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b"><tr>{["Patient Details", "Test", "Critical values", "Referrer", "Call log", "Action"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {shown.map(({ row: r, values, calls }) => (
                <tr key={r.id}>
                  <td className={td}>
                    <Link href={`/lab/patient/${r.patientId}`} className="font-medium hover:underline">{r.name}</Link>
                    <span className="block text-xs text-muted-foreground">{r.uhid} · {r.age} {r.gender} · {r.patientType}</span>
                    <a href={`tel:${r.phone}`} className="text-xs hover:underline">{r.phone}</a>
                  </td>
                  <td className={td}>
                    <Link href={`/lab/test/${r.id}`} className="hover:underline">{r.test}</Link>
                    <span className="block font-mono text-xs text-muted-foreground">{r.sampleId}</span>
                  </td>
                  <td className={`${td} text-destructive`}>{values.length ? values.map((v, i) => <span key={i} className="block">{v}</span>) : "Marked critical"}</td>
                  <td className={td}>{r.referrer}</td>
                  <td className={`${td} text-xs`}>
                    {calls.length === 0 && <Badge variant="destructive">Call pending</Badge>}
                    {calls.map((c) => (
                      <span key={c.id} className="block">
                        {dateTime(c.at)}: {c.detail} <span className="text-muted-foreground">(by {c.by})</span>
                      </span>
                    ))}
                  </td>
                  <td className={td}>
                    <Button size="sm" onClick={() => { setTarget(r); setForm({ ...blank, at: nowIst() }) }}>Log call</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No critical tests.</p>}
        </CardContent>
      </Card>
      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Critical callout: {target?.name} · {target?.test}</DialogTitle></DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (target) run(() => logCallout({ testId: target.id, ...form }), "Call logged", (ok) => ok && setTarget(null))
            }}
          >
            <div className="space-y-1"><Label htmlFor="co-to">Informed to</Label><Input id="co-to" required value={form.informedTo} onChange={(e) => set({ informedTo: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label htmlFor="co-role">Designation / relation</Label><Input id="co-role" value={form.role} onChange={(e) => set({ role: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="co-phone">Phone called</Label><Input id="co-phone" value={form.phone} onChange={(e) => set({ phone: e.target.value })} /></div>
            </div>
            <div className="space-y-1"><Label htmlFor="co-at">Time of call</Label><Input id="co-at" type="datetime-local" required value={form.at} onChange={(e) => set({ at: e.target.value })} /></div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.readBack} onChange={(e) => set({ readBack: e.target.checked })} /> Value read back and confirmed</label>
            <div className="space-y-1"><Label htmlFor="co-notes">Notes</Label><Textarea id="co-notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></div>
            <Button type="submit" disabled={pending}>Save call</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
