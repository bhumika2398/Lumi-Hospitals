"use client"

import { useEffect, useRef, useState } from "react"
import { Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { searchPatients } from "@/actions/lab-billing"
import type { PatientHit } from "./shared"

const LABEL = "Search By Name, Phone, National Id, MRN, Accession No, DOB(DDMMYYYY)"

export function PatientSearchBox({ onPick }: { onPick: (id: string) => void }) {
  const [q, setQ] = useState("")
  const [result, setResult] = useState<{ q: string; hits: PatientHit[] }>({ q: "", hits: [] })
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  const term = q.trim()

  useEffect(() => {
    if (term.length < 2) return
    let live = true
    const timer = setTimeout(async () => {
      const hits = await searchPatients(term)
      if (live) setResult({ q: term, hits })
    }, 250)
    return () => { live = false; clearTimeout(timer) }
  }, [term])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "j") { e.preventDefault(); ref.current?.focus() }
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [])

  function pick(id: string) {
    setQ("")
    setOpen(false)
    onPick(id)
  }

  return (
    <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <Input
        ref={ref}
        value={q}
        placeholder={LABEL}
        aria-label={LABEL}
        className="pr-20"
        onFocus={() => setOpen(true)}
        onChange={(e) => { setQ(e.target.value); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && result.q === term && result.hits[0]) { e.preventDefault(); pick(result.hits[0].id) }
          if (e.key === "Escape") setOpen(false)
        }}
      />
      <span className="pointer-events-none absolute top-1.5 right-2.5 flex items-center gap-2 text-[10px] text-muted-foreground">ctrl+j <Search className="h-4 w-4" /></span>
      {open && term.length >= 2 && (
        <ul className="absolute z-40 mt-1 max-h-72 w-full overflow-y-auto rounded-md border bg-popover text-sm shadow-lg">
          {result.q !== term && <li className="px-3 py-2 text-muted-foreground">Searching…</li>}
          {result.q === term && result.hits.length === 0 && <li className="px-3 py-2 text-muted-foreground">No patient found</li>}
          {result.q === term && result.hits.map((h) => (
            <li key={h.id}>
              <button type="button" className="flex w-full flex-wrap gap-x-3 border-b px-3 py-1.5 text-left hover:bg-accent" onClick={() => pick(h.id)}>
                <span className="font-medium">{h.name}</span>
                <span>{h.ageSex}</span>
                <span className="font-mono text-xs">{h.uhid}</span>
                <span>{h.phone}</span>
                {h.mrn && <span className="text-muted-foreground">MRN {h.mrn}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
