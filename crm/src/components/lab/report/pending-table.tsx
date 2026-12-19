"use client"

import Link from "next/link"
import { Fragment, useState } from "react"
import { ChevronDown, ChevronRight, Info, MoreVertical } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { sampleAction, type SampleAction } from "@/actions/lab-flow"
import { submitTests } from "@/actions/lab-report"
import { useLabAction } from "./use-lab-action"

export type PendingRow = {
  id: string
  billId: string | null
  billNo: string
  test: string
  status: string
  day: string
  accession: string
  due: boolean
  tat: string
  late: boolean
  reviews: number
  canSubmit: boolean
  submitted: boolean
  hasReport: boolean
  critical: boolean
}

const COLUMNS = [["billNo", "Bill ID"], ["test", "Test"], ["status", "Status"], ["accession", "Accession Date"]] as const

export function PendingTable({ rows }: { rows: PendingRow[] }) {
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [closed, setClosed] = useState<string[]>([])
  const { pending, run } = useLabAction()
  const applied = Object.values(filters).some(Boolean)
  const shown = rows.filter((r) => COLUMNS.every(([k]) => r[k].toLowerCase().includes((filters[k] ?? "").toLowerCase())))
  const days = [...new Set(shown.map((r) => r.day))]
  const act = (id: string, action: SampleAction, ask?: string) => {
    const reason = ask ? window.prompt(ask) : ""
    if (reason !== null) run(() => sampleAction([id], action, reason), "Updated")
  }
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold">Rows: {shown.length}</span>
        {applied && (
          <span className="flex items-center gap-1">
            <Info className="h-3.5 w-3.5 text-blue-600" />Filters Applied - You may not be seeing all reports
            <button type="button" className="text-primary hover:underline" onClick={() => setFilters({})}>Clear Filters</button>
          </span>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm font-medium text-foreground">
          <thead className="bg-muted text-left text-sm font-semibold">
            <tr>
              {COLUMNS.map(([k, label]) => (
                <th key={k} className="p-2 align-top">
                  {label}
                  <Input value={filters[k] ?? ""} onChange={(e) => setFilters({ ...filters, [k]: e.target.value })} aria-label={`Filter ${label}`} placeholder="Filter" className="mt-1 h-6 text-xs" />
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody className="divide-y">
            {days.map((day) => {
              const own = shown.filter((r) => r.day === day)
              const open = !closed.includes(day)
              return (
                <Fragment key={day}>
                  <tr className="bg-muted/30">
                    <td colSpan={5} className="p-2 text-xs font-semibold">
                      <button type="button" className="flex items-center gap-1" onClick={() => setClosed(open ? [...closed, day] : closed.filter((d) => d !== day))}>
                        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}{day} ({own.length})
                      </button>
                    </td>
                  </tr>
                  {open && own.map((r) => (
                    <tr key={r.id}>
                      <td className="p-2">
                        {r.billId ? <a className="hover:underline" href={`/api/pdf/bill/${r.billId}`} target="_blank" rel="noopener noreferrer">{r.billNo}</a> : r.billNo}
                        <span className="mt-1 flex flex-wrap gap-1">
                          {r.due && <Badge variant="destructive">Due</Badge>}
                          {r.tat && <Badge className={r.late ? "bg-destructive text-white" : "bg-cyan-600 text-white"}>{r.tat}</Badge>}
                        </span>
                      </td>
                      <td className="p-2"><Link href={`/lab/test/${r.id}`} className="hover:underline">{r.test}</Link>{r.critical && <Badge variant="destructive" className="ml-1">Critical</Badge>}</td>
                      <td className="p-2"><Badge variant="secondary">{r.status}</Badge></td>
                      <td className="p-2 whitespace-nowrap">{r.accession}</td>
                      <td className="p-2">
                        <span className="flex items-center justify-end gap-1">
                          <Button size="sm" nativeButton={false} render={<Link href={`/lab/test/${r.id}`}>Review <span className="ml-1 rounded bg-background px-1 text-xs text-foreground">{r.reviews}</span></Link>} />
                          <span title={r.canSubmit ? undefined : r.submitted ? "Already submitted for approval" : r.hasReport ? "Nothing to submit" : "Enter results first"}>
                            <Button size="sm" className="bg-green-700 text-white hover:bg-green-800" disabled={pending || !r.canSubmit} onClick={() => run(() => submitTests([r.id]), "Submitted")}>
                              {r.submitted ? "Submitted" : "Submit"}
                            </Button>
                          </span>
                          <DropdownMenu>
                            <DropdownMenuTrigger render={<Button size="sm" variant="ghost" aria-label={`More for ${r.test}`}><MoreVertical className="h-4 w-4" /></Button>} />
                            <DropdownMenuContent className="w-52">
                              <DropdownMenuItem render={<Link href={`/lab/test/${r.id}`}>Open result entry</Link>} />
                              {r.hasReport && <DropdownMenuItem render={<Link href={`/lab/report/${r.id}`}>View Report</Link>} />}
                              <DropdownMenuItem render={<a href={`/api/sample-label?ids=${r.id}`} target="_blank" rel="noopener noreferrer">Print sample label</a>} />
                              <DropdownMenuItem onClick={() => act(r.id, "critical")}>{r.critical ? "Unmark critical" : "Mark critical"}</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => act(r.id, "outsource")}>Toggle outsourced</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => act(r.id, "rerun", "Reason for rerun?")}>Rerun</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => act(r.id, "cancel", "Reason for cancelling?")}>Cancel test</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </span>
                      </td>
                    </tr>
                  ))}
                </Fragment>
              )
            })}
          </tbody>
        </table>
        {!shown.length && <p className="p-3 text-sm font-medium">No pending reports.</p>}
      </div>
    </div>
  )
}
