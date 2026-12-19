"use client"

import Link from "next/link"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { Input } from "@/components/ui/input"

export type DayPatient = { id: string; name: string; meta: string; pending: number; completed: number; signed: number; search: string }

const BADGES = [
  ["pending", "bg-slate-500", "In progress"],
  ["completed", "bg-blue-600", "Waiting for signature"],
  ["signed", "bg-green-600", "Signed"],
] as const

export function DayPatientList({ patients, activeId, day, label, tab }: { patients: DayPatient[]; activeId: string; day: string; label: string; tab: string }) {
  const router = useRouter()
  const [q, setQ] = useState("")
  const needle = q.trim().toLowerCase()
  const shown = needle ? patients.filter((p) => p.search.includes(needle)) : patients
  return (
    <aside className="space-y-2 rounded-lg border bg-card p-2 lg:sticky lg:top-2 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
      <Link href="/lab/worklist?status=all" className="flex items-center gap-1 text-sm font-medium"><ChevronLeft className="h-4 w-4" />Back</Link>
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold">Filters Applied</span>
        <button type="button" className="text-primary hover:underline" onClick={() => { setQ(""); router.push(`/lab/patient/${activeId}?tab=${tab}`) }}>Clear</button>
      </div>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Patient Name, ID, Accession, Bill ID" aria-label="Search patients of the day" className="h-8 text-xs" />
      <Input type="date" value={day} aria-label="Day" className="h-8 text-xs" onChange={(e) => e.target.value && router.push(`/lab/patient/${activeId}?tab=${tab}&date=${e.target.value}`)} />
      <p className="text-xs font-semibold text-muted-foreground">{label} ({shown.length})</p>
      {shown.length === 0 && <p className="text-xs text-muted-foreground">No patients for this day.</p>}
      {shown.map((p) => (
        <Link key={p.id} href={`/lab/patient/${p.id}?tab=${tab}&date=${day}`} className={`block rounded-md border p-2 text-xs ${p.id === activeId ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
          <span className="block font-semibold uppercase">{p.name}</span>
          <span className="flex items-center justify-between gap-1">
            {p.meta}
            <span className="flex gap-1">
              {BADGES.map(([k, cls, title]) => (p[k] ? <span key={k} title={title} className={`rounded px-1.5 text-[10px] font-semibold text-white ${cls}`}>{p[k]}</span> : null))}
            </span>
          </span>
        </Link>
      ))}
    </aside>
  )
}
