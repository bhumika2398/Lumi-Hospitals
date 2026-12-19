"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Settings } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { bulkRegister } from "@/actions/lab-billing"
import { PATIENT_TYPES, rupees, selectCls, type CatalogTest } from "./shared"
import { TestPicker } from "./test-picker"
import type { FormDefaults } from "./registration-form"

export function RegistrationToolbar({ tests, defaults, onDefaults }: { tests: CatalogTest[]; defaults: FormDefaults; onDefaults: (d: FormDefaults) => void }) {
  const [open, setOpen] = useState<"price" | "bulk" | "settings" | null>(null)
  const [picked, setPicked] = useState<CatalogTest[]>([])
  const [csv, setCsv] = useState("")
  const [result, setResult] = useState<{ created: string[]; failed: string[] } | null>(null)
  const [pending, start] = useTransition()
  const total = picked.reduce((s, t) => s + (t.price ?? 0), 0)
  const close = () => setOpen(null)

  function upload() {
    start(async () => {
      const res = await bulkRegister(csv)
      if (res.error) return void toast.error(res.error)
      setResult(res)
      if (res.created.length) {
        setCsv("")
        toast.success(`Registered ${res.created.length} patient(s)`)
      }
    })
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={() => setOpen("price")}>Calculate Price</Button>
      <Button variant="outline" size="sm" onClick={() => { setResult(null); setOpen("bulk") }}>Bulk Registration</Button>
      <Button variant="outline" size="sm" aria-label="Registration settings" onClick={() => setOpen("settings")}><Settings className="h-4 w-4" /></Button>

      <Dialog open={open === "price"} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Calculate Price</DialogTitle><DialogDescription>Pick tests to quote a total. Nothing is billed.</DialogDescription></DialogHeader>
          <TestPicker tests={tests} exclude={picked.map((t) => t.name)} onPick={(t) => setPicked((all) => [...all, t])} />
          {picked.length > 0 && (
            <ul className="max-h-56 overflow-y-auto">
              {picked.map((t) => (
                <li key={t.name} className="flex items-center justify-between gap-2 border-b py-1">
                  <span>{t.name}</span>
                  <span className="flex items-center gap-2">{t.price === null ? "Price not set" : rupees(t.price)}
                    <Button variant="ghost" size="sm" aria-label={`Remove ${t.name}`} onClick={() => setPicked((all) => all.filter((x) => x.name !== t.name))}>✕</Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="flex justify-between text-base font-semibold"><span>Total ({picked.length})</span><span>{rupees(total)}</span></p>
          <Button variant="outline" onClick={() => setPicked([])} disabled={!picked.length}>Clear all</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={open === "bulk"} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Bulk Registration</DialogTitle><DialogDescription>One patient per line: name,gender,age,phone (age in years, 10-digit phone).</DialogDescription></DialogHeader>
          <Textarea rows={8} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="name,gender,age,phone" aria-label="Patients CSV" />
          <input type="file" accept=".csv,text/csv" aria-label="Upload CSV file" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setCsv(await file.text()) }} />
          {result && (
            <div className="max-h-40 overflow-y-auto text-xs">
              <p className="font-medium">Registered {result.created.length}, failed {result.failed.length}</p>
              {result.created.map((r) => <p key={r}>{r}</p>)}
              {result.failed.map((r) => <p key={r} className="text-destructive">{r}</p>)}
            </div>
          )}
          <Button onClick={upload} disabled={pending || !csv.trim()}>{pending ? "Registering…" : "Register all"}</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={open === "settings"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registration settings</DialogTitle><DialogDescription>Saved on this computer.</DialogDescription></DialogHeader>
          <label className="flex items-center gap-2"><input type="checkbox" checked={defaults.showHistory} onChange={(e) => onDefaults({ ...defaults, showHistory: e.target.checked })} /> Show Patient Medical History panel</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={defaults.whatsapp} onChange={(e) => onDefaults({ ...defaults, whatsapp: e.target.checked })} /> Tick &quot;Send whatsapp message&quot; by default</label>
          <label className="space-y-1">
            <span>Default patient type</span>
            <select className={selectCls} value={defaults.patientType} onChange={(e) => onDefaults({ ...defaults, patientType: e.target.value })}>{PATIENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          </label>
          <Button onClick={close}>Done</Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}
