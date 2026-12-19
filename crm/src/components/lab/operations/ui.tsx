"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { selectCls } from "@/components/lab/operations/styles"
import { tatText } from "@/lib/lab/workflow"
import type { OpRow } from "@/components/lab/operations/shared"

/** Solid turnaround badge: red when exceeded, amber in the last hour, green otherwise. */
export function TatBadge({ min }: { min: number }) {
  const tone = min < 0 ? "bg-red-600 text-white" : min <= 60 ? "bg-amber-400 text-black" : "bg-green-700 text-white"
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold whitespace-nowrap ${tone}`}>{tatText(min)}</span>
}

export const SEARCH_HINT = "Select by Patient Id / Name / Accession Number / National ID / DOB (DDMMYYYY)"

export function Picker({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: (string | [string, string])[] }) {
  return (
    <select className={selectCls} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">{label}</option>
      {options.map((o) => {
        const [v, text] = typeof o === "string" ? [o, o] : o
        return <option key={v} value={v}>{text}</option>
      })}
    </select>
  )
}

export function DateRange({ from, to, onFrom, onTo }: { from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void }) {
  return (
    <span className="col-span-2 flex items-center gap-1 text-xs font-medium text-foreground/80">
      <Input type="date" className="w-36" value={from} onChange={(e) => onFrom(e.target.value)} aria-label="From date" />
      to
      <Input type="date" className="w-36" value={to} onChange={(e) => onTo(e.target.value)} aria-label="To date" />
    </span>
  )
}

export function Flags({ r }: { r: Pick<OpRow, "emergency" | "critical" | "rerun" | "outsourced"> }) {
  return (
    <>
      {r.emergency && <Badge variant="destructive" className="mr-1">Emergency</Badge>}
      {r.critical && <Badge variant="destructive" className="mr-1">Critical</Badge>}
      {r.rerun && <Badge variant="secondary" className="mr-1">{r.rerun === "DONE" ? "Rerun done" : "Rerun"}</Badge>}
      {r.outsourced && <Badge variant="outline" className="mr-1">Outsourced</Badge>}
    </>
  )
}

/** Runs a server action, reports errors, refreshes the page and the menu counts. */
export function useRun() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<{ error?: string }>, done?: string, after?: (ok: boolean) => void) =>
    start(async () => {
      const res = await fn()
      if (res.error) toast.error(res.error)
      else {
        if (done) toast.success(done)
        window.dispatchEvent(new Event("lab-changed"))
        router.refresh()
      }
      after?.(!res.error)
    })
  return { pending, run }
}
