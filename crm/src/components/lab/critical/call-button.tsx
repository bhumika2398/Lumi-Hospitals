"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { logCriticalCall } from "@/actions/lab-critical"

const nowIst = () => new Date().toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }).slice(0, 16).replace(" ", "T")

/** Log the call for one critical value. `heads` are the lab doctors who normally phone it through. */
export function CallButton({ alert, heads, me, done }: { alert: { id: string; patient: string; analyte: string; value: string }; heads: string[]; me: string; done?: boolean }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ informedBy: me, informedTo: "", role: "", phone: "", at: "", readBack: true, notes: "" })
  const [pending, start] = useTransition()
  const router = useRouter()
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }))
  return (
    <>
      <Button size="sm" variant={done ? "outline" : "default"} onClick={() => { setForm((f) => ({ ...f, at: nowIst() })); setOpen(true) }}>{done ? "Edit call" : "Log call"}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Critical value: {alert.analyte} {alert.value} · {alert.patient}</DialogTitle></DialogHeader>
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault()
            start(async () => {
              const r = await logCriticalCall({ alertId: alert.id, ...form })
              if (r.error) return void toast.error(r.error)
              toast.success("Call logged")
              setOpen(false)
              router.refresh()
            })
          }}>
            <div className="space-y-1"><Label htmlFor="cv-by">Informed by</Label><Input id="cv-by" list="cv-heads" required value={form.informedBy} onChange={(e) => set({ informedBy: e.target.value })} /><datalist id="cv-heads">{heads.map((h) => <option key={h} value={h} />)}</datalist></div>
            <div className="space-y-1"><Label htmlFor="cv-to">Informed to (doctor)</Label><Input id="cv-to" required value={form.informedTo} onChange={(e) => set({ informedTo: e.target.value })} placeholder="Name of the doctor who received the value" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label htmlFor="cv-role">Designation / ward</Label><Input id="cv-role" value={form.role} onChange={(e) => set({ role: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="cv-phone">Phone called</Label><Input id="cv-phone" value={form.phone} onChange={(e) => set({ phone: e.target.value })} /></div>
            </div>
            <div className="space-y-1"><Label htmlFor="cv-at">Date and time of call</Label><Input id="cv-at" type="datetime-local" required value={form.at} onChange={(e) => set({ at: e.target.value })} /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.readBack} onChange={(e) => set({ readBack: e.target.checked })} /> Value read back and confirmed by the doctor</label>
            <div className="space-y-1"><Label htmlFor="cv-notes">Notes</Label><Textarea id="cv-notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></div>
            <Button type="submit" disabled={pending}>Save call</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
