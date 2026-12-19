"use client"

import { Fragment, useState } from "react"
import { Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { rupees, type CatalogTest } from "./shared"

/** Searchable test dropdown showing each test's code and price. */
export function TestPicker({ tests, exclude, onPick, autoFocus, label = "Search test by name or code" }: { tests: CatalogTest[]; exclude: string[]; onPick: (t: CatalogTest) => void; autoFocus?: boolean; label?: string }) {
  const [q, setQ] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const term = q.trim().toLowerCase()
  const found = tests.filter((t) => !exclude.includes(t.name) && (!term || t.name.toLowerCase().includes(term) || t.code.toLowerCase().includes(term) || t.group.toLowerCase().includes(term))).slice(0, 150)

  function pick(t?: CatalogTest) {
    if (!t) return
    onPick(t)
    setQ("")
    setActive(0)
    setOpen(false)
  }

  return (
    <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <Input
        value={q}
        autoFocus={autoFocus}
        placeholder={label}
        aria-label={label}
        className="pr-8"
        onClick={() => setOpen(true)}
        onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, found.length - 1)) }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
          else if (e.key === "Enter") { e.preventDefault(); if (open) pick(found[active]) }
          else if (e.key === "Escape") setOpen(false)
        }}
      />
      <Search className="pointer-events-none absolute top-2 right-2.5 h-4 w-4 text-muted-foreground" />
      {open && (
        <ul className="absolute z-40 mt-1 max-h-72 w-full overflow-y-auto rounded-md border bg-popover text-sm shadow-lg">
          {found.length === 0 && <li className="px-3 py-2 text-muted-foreground">No test found</li>}
          {found.map((t, i) => (
            <Fragment key={t.name}>
            {t.group !== found[i - 1]?.group && <li className="sticky top-0 border-b bg-muted px-3 py-1 text-xs font-bold uppercase">{t.group}</li>}
            <li>
              <button type="button" className={`block w-full border-b px-3 py-1.5 text-left ${i === active ? "bg-accent" : ""}`} onMouseEnter={() => setActive(i)} onClick={() => pick(t)}>
                <span className="block font-medium">{t.name}</span>
                <span className="block text-xs font-medium text-foreground/80">({t.code})</span>
                <span className="block text-xs">{t.sampleType} · Price: {t.price === null ? "not set" : rupees(t.price)}</span>
              </button>
            </li>
            </Fragment>
          ))}
        </ul>
      )}
    </div>
  )
}
