"use client"

import Link from "next/link"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { sampleAction } from "@/actions/lab-flow"

export interface PrintRow {
  id: string
  signedAt: string
  signedBy: string
  sampleId: string
  patient: string
  patientId: string
  uhid: string
  test: string
  department: string
  referrer: string
  due: number
  printedAt: string
}

export function ReportPrintTable({ rows }: { rows: PrintRow[] }) {
  const router = useRouter()
  const [picked, setPicked] = useState<string[]>([])
  const [pending, start] = useTransition()
  const selected = picked.filter((id) => rows.some((r) => r.id === id))
  const all = rows.length > 0 && selected.length === rows.length

  function print(ids: string[], letterhead: boolean, download = false) {
    if (!ids.length) return void toast.error("Select at least one report")
    // the report PDF takes at most 40 tests at a time
    if (ids.length > 40) return void toast.error("Select at most 40 reports at a time")
    window.open(`/api/lab-report?ids=${ids.join(",")}&letterhead=${letterhead ? 1 : 0}${download ? "&download=1" : ""}`, "_blank", "noopener")
  }
  function markDone(ids: string[]) {
    if (!ids.length) return void toast.error("Select at least one report")
    start(async () => {
      const res = await sampleAction(ids, "printed")
      if (res.error) return void toast.error(res.error)
      toast.success("Marked as printed")
      setPicked([])
      window.dispatchEvent(new Event("lab-changed"))
      router.refresh()
    })
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm">{selected.length} selected</span>
        <Button size="sm" onClick={() => print(selected, true)}>Print with letterhead</Button>
        <Button size="sm" variant="outline" onClick={() => print(selected, false)}>Print without letterhead</Button>
        <Button size="sm" variant="outline" onClick={() => print(selected, true, true)}>Download</Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => markDone(selected)}>Mark print done</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs font-medium text-foreground/80">
              <th className="p-2"><input type="checkbox" aria-label="Select all" checked={all} onChange={() => setPicked(all ? [] : rows.map((r) => r.id))} /></th>
              {["Signed on", "Sample ID", "Patient", "Test", "Referral", "Due", "Print status", "Actions"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b align-top">
                <td className="p-2"><input type="checkbox" aria-label={`Select ${r.test} of ${r.patient}`} checked={selected.includes(r.id)} onChange={() => setPicked((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id]))} /></td>
                <td className="p-2 whitespace-nowrap">{r.signedAt}<span className="block text-xs font-medium text-foreground/80">{r.signedBy}</span></td>
                <td className="p-2 font-mono text-xs">{r.sampleId}</td>
                <td className="p-2"><Link className="font-medium underline" href={`/lab/patient/${r.patientId}`}>{r.patient}</Link><span className="block text-xs font-medium text-foreground/80">{r.uhid}</span></td>
                <td className="p-2">{r.test}<span className="block text-xs font-medium text-foreground/80">{r.department}</span></td>
                <td className="p-2">{r.referrer}</td>
                <td className={`p-2 ${r.due > 0 ? "font-semibold text-destructive" : ""}`}>{r.due > 0 ? `₹${r.due}` : "-"}</td>
                <td className="p-2">{r.printedAt ? <>Printed<span className="block text-xs font-medium text-foreground/80">{r.printedAt}</span></> : "Pending"}</td>
                <td className="p-2 whitespace-nowrap">
                  <Button size="sm" variant="ghost" onClick={() => print([r.id], true)}>With letterhead</Button>
                  <Button size="sm" variant="ghost" onClick={() => print([r.id], false)}>Without</Button>
                  {!r.printedAt && <Button size="sm" variant="ghost" disabled={pending} onClick={() => markDone([r.id])}>Done</Button>}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={9} className="p-6 text-center text-muted-foreground">No signed reports for these filters.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
