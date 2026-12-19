"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { ClipboardList, FlaskConical, Gauge, IndianRupee, ListChecks, Search, UserPlus , FileText } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { LAB_MENU } from "@/lib/lab/menu"
import { labMenuState } from "@/actions/lab-session"

const ICONS: Record<string, typeof Search> = { Registration: UserPlus, "Reports & Trends": FileText, Accession: FlaskConical, Operation: Gauge, "Waiting List": ClipboardList, "Worklists & Operations": ListChecks, Finance: IndianRupee }

/** The laboratory home: every section of the left menu, laid out in the middle of the screen. */
export function LabHome({ head }: { head: boolean }) {
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [find, setFind] = useState("")
  useEffect(() => {
    let live = true
    labMenuState().then((s) => live && s && setCounts(s.counts)).catch(() => {})
    return () => {
      live = false
    }
  }, [])
  const q = find.trim().toLowerCase()

  return (
    <div data-lab-home className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl tracking-tight">Laboratory</h1>
        <div className="relative w-full max-w-xs">
          <Search className="absolute top-2 left-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a section" aria-label="Find a section" className="pl-8" />
        </div>
      </div>

      {LAB_MENU.filter((g) => head || !g.head).map((group) => {
        const items = group.items.filter((i) => (head || !i.head) && (!q || i.label.toLowerCase().includes(q)))
        if (!items.length) return null
        const Icon = ICONS[group.label] ?? ListChecks
        const sections = [...new Set(items.map((i) => i.section ?? ""))]
        return (
          <Card key={group.label}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base font-bold"><Icon className="h-5 w-5 text-primary" /> {group.label}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {sections.map((section) => (
                <div key={section} className="grid gap-2 sm:grid-cols-[9rem_1fr]">
                  <p className="pt-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">{section}</p>
                  <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-4">
                    {items.filter((i) => (i.section ?? "") === section).map((i) => (
                      <Link key={i.label} href={i.href} className="flex min-h-10 items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-sm font-semibold text-foreground hover:border-primary hover:bg-primary/8">
                        <span>{i.label}</span>
                        {i.count && <span className="rounded-full bg-primary px-2 text-xs font-bold tabular-nums text-primary-foreground">{counts[i.count] ?? 0}</span>}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
