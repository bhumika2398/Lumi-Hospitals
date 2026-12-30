"use client"

import Link from "next/link"
import { useState, type ReactNode } from "react"
import { ChevronDown, ChevronLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { sampleAction } from "@/actions/lab-flow"
import { submitTests } from "@/actions/lab-report"
import { useLabAction } from "./use-lab-action"

export type Scope = { key: string; label: string; ids: string[]; printed: boolean; canSubmit: boolean }
const TRENDS = [["v2", "Trend Report V2", true], ["compact", "Trend Report Compact V2", true], ["report", "Trends Report", false]] as const

export function ReportViewer({ patientId, testId, scopes, initialScope, initialDoc = "standard", icu, version, side, queue, summary }: { patientId: string; testId: string; scopes: Scope[]; initialScope: string; initialDoc?: string; icu: boolean; version: number; side: ReactNode; queue: ReactNode; summary: ReactNode }) {
  const [scopeKey, setScope] = useState(initialScope)
  const [doc, setDoc] = useState(initialDoc) // standard | smart | v2 | compact | report
  const [letterhead, setLetterhead] = useState(true)
  const [hours, setHours] = useState(0)
  const [full, setFull] = useState(false)
  const { pending, run } = useLabAction()
  const scope = scopes.find((s) => s.key === scopeKey) ?? scopes[0]
  const head = letterhead ? "" : "&letterhead=0"
  const url = doc === "standard"
    ? (scope.ids.length ? `/api/lab-report?ids=${scope.ids.join(",")}${head}&v=${version}` : "")
    : `/api/lab-trends?patientId=${patientId}&type=${doc}&hours=${hours}${head}&v=${version}`

  return (
    <div className="grid gap-3 lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_14rem]">
      <div className="min-w-0 space-y-2 self-start">
      <aside className="space-y-2 rounded-lg border bg-card p-2 text-foreground">
        <Link href={`/lab/test/${testId}`} className="flex items-center gap-1 text-sm font-medium"><ChevronLeft className="h-4 w-4" />Back</Link>
        <p className="font-semibold">Patient Trends</p>
        {TRENDS.map(([key, label, beta]) => (
          <button key={key} type="button" onClick={() => setDoc(key)} className={`flex w-full items-center justify-between gap-1 rounded-md border p-2 text-left text-sm ${doc === key ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted"}`}>
            {label}
            {beta && <Badge className="bg-orange-500 text-white">BETA</Badge>}
          </button>
        ))}
        {icu && doc !== "standard" && doc !== "smart" && (
          <div className="flex flex-wrap gap-1">
            {[0, 24, 48, 72].map((h) => <Button key={h} size="sm" variant={hours === h ? "default" : "outline"} onClick={() => setHours(h)}>{h ? `${h} h` : "All"}</Button>)}
          </div>
        )}
      </aside>
      {queue}
      </div>

      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">Not able to view PDF? {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="text-primary underline">Click here</a> : "No report yet."}</p>
          <div className="flex flex-wrap items-center gap-2">
            {doc !== "standard" && <Button size="sm" variant="outline" onClick={() => setDoc("standard")}>Standard Report</Button>}
            <Button size="sm" variant={doc === "smart" ? "default" : "outline"} onClick={() => setDoc("smart")}>Smart Report</Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button size="sm" className="gap-1">{scope.label}<ChevronDown className="h-3.5 w-3.5" /></Button>} />
              <DropdownMenuContent className="w-52">
                {scopes.map((s) => <DropdownMenuItem key={s.key} onClick={() => { setScope(s.key); setDoc("standard") }}>{s.label} ({s.ids.length})</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button size="sm" variant="secondary" aria-pressed={letterhead} onClick={() => setLetterhead(!letterhead)}>{letterhead ? "With Letterhead" : "Without Letterhead"}</Button>
            <Button size="sm" variant="outline" disabled={pending || !scope.ids.length} title={scope.ids.length ? undefined : "No saved report to print"} onClick={() => run(() => sampleAction(scope.ids, "printed"), "Marked as print done")}>{scope.printed ? "Print Done ✓" : "Mark As Print Done"}</Button>
          </div>
        </div>
        {doc === "smart" && summary}
        {url && <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => setFull(true)}>View full page</Button></div>}
        {url && full && <Button className="fixed top-3 right-6 z-[60]" onClick={() => setFull(false)}>Close full page</Button>}
        {url ? <iframe key={url} title="Lab report PDF" src={url} className={full ? "fixed inset-0 z-50 h-screen w-screen bg-background" : "h-[75vh] w-full rounded-md border"} /> : <p className="rounded-lg border p-6 text-sm font-medium">No results saved for this order yet.</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" nativeButton={false} render={<Link href={`/lab/test/${testId}`}>Edit / Amend Values</Link>} />
          <Button disabled={pending || !scope.canSubmit} title={scope.canSubmit ? undefined : "Nothing left to submit"} onClick={() => run(() => submitTests(scope.ids), "Submitted")}>{scope.ids.length > 1 ? "Submit All" : "Submit"}</Button>
        </div>
      </div>

      <div className="self-start lg:col-start-2 xl:col-start-auto">{side}</div>
    </div>
  )
}
