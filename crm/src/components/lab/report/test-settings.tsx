"use client"

import Link from "next/link"
import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { sampleAction, type SampleAction } from "@/actions/lab-flow"
import { useLabAction } from "./use-lab-action"
import { ordinalStamp } from "./trend-data"

export type TestMeta = {
  id: string
  stage: string
  critical: boolean
  outsourced: boolean
  hasReport: boolean
  printed: boolean
  whatsapp: string
  events: { id: string; at: string; byName: string; action: string; detail: string | null }[]
}
export type ViewSettings = { method: boolean; range: boolean }

export function TestSettings({ meta, view, onView }: { meta: TestMeta; view: ViewSettings; onView: (v: ViewSettings) => void }) {
  const { run } = useLabAction()
  const [audit, setAudit] = useState(false)
  const act = (action: SampleAction, ask?: string) => {
    const reason = ask ? window.prompt(ask) : ""
    if (reason !== null) run(() => sampleAction([meta.id], action, reason), "Updated")
  }
  const signed = meta.stage === "SIGNED" || meta.stage === "DISPATCHED"
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size="sm" className="gap-1">Settings<ChevronDown className="h-3.5 w-3.5" /></Button>} />
        <DropdownMenuContent className="w-56">
          <DropdownMenuCheckboxItem checked={view.method} onCheckedChange={(v) => onView({ ...view, method: !!v })}>Show method</DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={view.range} onCheckedChange={(v) => onView({ ...view, range: !!v })}>Show reference range</DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => act("critical")}>{meta.critical ? "Unmark critical" : "Mark critical"}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => act("outsource")}>{meta.outsourced ? "Not outsourced" : "Mark outsourced"}</DropdownMenuItem>
          {(meta.stage === "PARTIAL" || meta.stage === "COMPLETED") && <DropdownMenuItem onClick={() => act("rerun", "Reason for rerun?")}>Rerun</DropdownMenuItem>}
          {!signed && meta.stage !== "CANCELLED" && <DropdownMenuItem onClick={() => act("cancel", "Reason for cancelling?")}>Cancel test</DropdownMenuItem>}
          {meta.stage === "SIGNED" && <DropdownMenuItem onClick={() => act("dispatch")}>Mark as sent to patient</DropdownMenuItem>}
          {signed && <DropdownMenuItem onClick={() => act("printed")}>{meta.printed ? "Printed ✓" : "Mark as print done"}</DropdownMenuItem>}
          {signed && meta.whatsapp && <DropdownMenuItem render={<a href={meta.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp patient</a>} />}
          <DropdownMenuSeparator />
          {meta.hasReport && <DropdownMenuItem render={<Link href={`/lab/report/${meta.id}`}>View Report</Link>} />}
          <DropdownMenuItem render={<a href={`/api/sample-label?ids=${meta.id}`} target="_blank" rel="noopener noreferrer">Print sample label</a>} />
          <DropdownMenuItem onClick={() => setAudit(true)}>Audit Trail</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={audit} onOpenChange={setAudit}>
        <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle>Audit Trail</DialogTitle></DialogHeader>
          <div className="space-y-1 text-xs">
            {meta.events.map((e) => (
              <p key={e.id} className="border-b pb-1">{ordinalStamp(e.at)} · {e.byName} · {e.action}{e.detail ? `: ${e.detail}` : ""}</p>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
