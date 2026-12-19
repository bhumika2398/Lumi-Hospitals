"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ExportCsvButton } from "@/components/lab/export-csv"
import { deleteLabRecord, saveLabRecord, setLabRecordStatus } from "@/actions/lab-records"
import { labModule, type LabField } from "@/lib/lab/modules"

export interface RegisterRecord {
  id: string
  data: Record<string, unknown>
  createdBy: string
}

const fieldClass = "rounded-lg border border-input bg-background px-2 text-sm"
const text = (v: unknown) => String(v ?? "")
const shown = (field: LabField, v: unknown) => {
  const s = text(v)
  if (!s) return "—"
  if (field.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(s)) return s.split("-").reverse().join("/")
  return s
}

export function RegisterModule({ slug, records, openNew }: { slug: string; records: RegisterRecord[]; openNew?: boolean }) {
  const mod = labModule(slug)!
  const router = useRouter()
  const [busy, start] = useTransition()
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Record<string, string>>(mod.defaults ?? {})
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const field = (key: string) => mod.fields.find((f) => f.key === key)!
  const statuses = field("status").options!

  const run = (action: () => Promise<{ error?: string }>, done: string, after?: () => void) =>
    start(async () => {
      const res = await action()
      if (res.error) return void toast.error(res.error)
      toast.success(done)
      window.dispatchEvent(new Event("lab-changed"))
      after?.()
      router.refresh()
    })

  const needle = search.trim().toLowerCase()
  const rows = records.filter((r) => {
    const date = mod.dateKey ? text(r.data[mod.dateKey]) : ""
    return (
      (!needle || mod.fields.some((f) => text(r.data[f.key]).toLowerCase().includes(needle))) &&
      mod.filters.every((k) => !filters[k] || text(r.data[k]) === filters[k]) &&
      (!from || date >= from) &&
      (!to || date <= to)
    )
  })
  const csv = [[...mod.fields.map((f) => f.label), "Entered by"], ...rows.map((r) => [...mod.fields.map((f) => text(r.data[f.key])), r.createdBy])]
  // long registers pair neighbouring columns so the table stays a table on a laptop screen
  const plain = mod.columns.filter((k) => k !== "status")
  const size = mod.columns.length > 7 ? 2 : 1
  const groups = [...Array.from({ length: Math.ceil(plain.length / size) }, (_, i) => plain.slice(i * size, i * size + size)), ...(mod.columns.includes("status") ? [["status"]] : [])]
  const money = mod.columns.filter((k) => field(k).label.includes("₹"))

  const blank = () => {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    return Object.fromEntries(mod.fields.map((f) => [f.key, f.key === "status" ? statuses[0] : f.key === mod.dateKey ? today : ""]))
  }

  const [editing, setEditing] = useState<{ id: string | null; values: Record<string, string> } | null>(() => (openNew ? { id: null, values: blank() } : null))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{mod.title}</h1>
          <p className="text-sm text-muted-foreground">{mod.description}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button type="button" onClick={() => setEditing({ id: null, values: blank() })}>Add new</Button>
          <ExportCsvButton rows={csv} name={`lab-${mod.slug}.csv`} />
          <Button type="button" variant="outline" onClick={() => window.print()}>Print</Button>
        </div>
      </div>

      <div className="lab-toolbar flex flex-wrap items-center gap-2 print:hidden">
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" aria-label="Search" className="w-56" />
        {mod.filters.map((k) => (
          <select key={k} value={filters[k] ?? ""} onChange={(e) => setFilters((x) => ({ ...x, [k]: e.target.value }))} aria-label={field(k).label} className={`${fieldClass} h-8`}>
            <option value="">{field(k).label}: all</option>
            {field(k).options!.map((o) => <option key={o}>{o}</option>)}
          </select>
        ))}
        {mod.dateKey && (
          <>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" className="w-40" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" className="w-40" />
          </>
        )}
        <Button type="button" variant="ghost" onClick={() => { setSearch(""); setFilters({}); setFrom(""); setTo("") }}>Clear</Button>
      </div>

      <div className="flex flex-wrap gap-1.5 print:hidden">
        {statuses.map((s) => (
          <button key={s} type="button" aria-pressed={filters.status === s} onClick={() => setFilters((x) => ({ ...x, status: x.status === s ? "" : s }))} className={`rounded-full border px-3 py-1 text-xs ${filters.status === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
            {s} · {records.filter((r) => r.data.status === s).length}
          </button>
        ))}
      </div>

      <Card>
        <CardContent>
          <p className="mb-2 text-xs text-muted-foreground">
            {rows.length} of {records.length} records
            {money.map((k) => ` · ${field(k).label}: ${rows.reduce((s, r) => s + (Number(r.data[k]) || 0), 0).toLocaleString("en-IN")}`)}
          </p>
          {!rows.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{records.length ? "No record matches these filters." : "No records yet. Use Add new."}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    {groups.map((g) => <th key={g[0]} className="px-2 py-1.5 font-medium">{g.map((k) => field(k).label).join(" / ")}</th>)}
                    <th className="px-2 py-1.5 font-medium print:hidden">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/50">
                      {groups.map((g) => (
                        <td key={g[0]} className="px-2 py-1.5">
                          {g[0] === "status" ? (
                            <select value={text(r.data.status)} disabled={busy} onChange={(e) => run(() => setLabRecordStatus(mod.slug, r.id, e.target.value), "Status updated")} aria-label="Status" className={`${fieldClass} h-7`}>
                              {!statuses.includes(text(r.data.status)) && <option value={text(r.data.status)}>{text(r.data.status) || "—"}</option>}
                              {statuses.map((s) => <option key={s}>{s}</option>)}
                            </select>
                          ) : (
                            // related fields share a cell: the first in bold, the second under it
                            g.map((k, i) => <span key={k} className={`block max-w-64 truncate ${i ? "text-xs text-muted-foreground" : g.length > 1 ? "font-semibold" : ""}`} title={`${field(k).label}: ${text(r.data[k])}`}>{shown(field(k), r.data[k])}</span>)
                          )}
                        </td>
                      ))}
                      <td className="whitespace-nowrap px-2 py-1.5 print:hidden">
                        <Button type="button" size="xs" variant="outline" className="mr-1" onClick={() => setEditing({ id: r.id, values: Object.fromEntries(mod.fields.map((f) => [f.key, text(r.data[f.key])])) })}>Edit</Button>
                        <Button type="button" size="xs" variant="destructive" disabled={busy} onClick={() => window.confirm("Delete this record?") && run(() => deleteLabRecord(mod.slug, r.id), "Record deleted")}>Delete</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit" : "Add"} · {mod.title}</DialogTitle>
          </DialogHeader>
          {editing && (
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault()
                run(() => saveLabRecord(mod.slug, editing.id, editing.values), "Saved", () => setEditing(null))
              }}
            >
              {mod.fields.map((f) => {
                const value = editing.values[f.key] ?? ""
                const set = (v: string) => setEditing({ id: editing.id, values: { ...editing.values, [f.key]: v } })
                return (
                  <label key={f.key} className={`block space-y-1 text-xs ${f.type === "textarea" ? "sm:col-span-2" : ""}`}>
                    {f.label}{f.required ? " *" : ""}
                    {f.type === "select" ? (
                      <select value={value} required={f.required} onChange={(e) => set(e.target.value)} className={`${fieldClass} h-8 w-full`}>
                        <option value="">Select</option>
                        {f.options!.map((o) => <option key={o}>{o}</option>)}
                      </select>
                    ) : f.type === "textarea" ? (
                      <textarea value={value} required={f.required} rows={3} onChange={(e) => set(e.target.value)} className={`${fieldClass} w-full py-1`} />
                    ) : (
                      <Input type={f.type} step={f.type === "number" ? "any" : undefined} value={value} required={f.required} onChange={(e) => set(e.target.value)} />
                    )}
                  </label>
                )
              })}
              <Button type="submit" disabled={busy} className="sm:col-span-2">{busy ? "Saving..." : "Save"}</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
