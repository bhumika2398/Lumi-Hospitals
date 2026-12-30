"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export type Field = {
  name: string
  label: string
  type?: "text" | "number" | "date" | "select" | "textarea" | "checkbox"
  options?: { value: string; label: string }[]
  required?: boolean
  value?: string | number | boolean
  placeholder?: string
}
type Result = { error?: string; id?: string }

const SELECT = "h-9 w-full rounded-lg border bg-background px-2 text-sm"

/** Button that opens a dialog with the given fields and submits them to a server action. */
export function FormDialog({ label, title, fields, action, variant = "default", size = "sm", submitLabel = "Save", note }: {
  label: string; title: string; fields: Field[]; action: (values: Record<string, unknown>) => Promise<Result>
  variant?: "default" | "outline" | "secondary" | "destructive"; size?: "default" | "sm" | "xs"; submitLabel?: string; note?: string
}) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState("")
  const [pending, start] = useTransition()
  const router = useRouter()

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const values: Record<string, unknown> = {}
    for (const f of fields) values[f.name] = f.type === "checkbox" ? fd.get(f.name) === "on" : (fd.get(f.name) ?? "")
    setError("")
    start(async () => {
      const r = await action(values)
      if (r.error) return setError(r.error)
      toast.success("Saved")
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError("") }}>
      <DialogTrigger render={<Button type="button" size={size} variant={variant} />}>{label}</DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          {note && <p className="text-xs text-muted-foreground">{note}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((f) => (
              <div key={f.name} className={f.type === "textarea" ? "space-y-1 sm:col-span-2" : f.type === "checkbox" ? "flex items-center gap-2 pt-5" : "space-y-1"}>
                {f.type === "checkbox" ? (
                  <>
                    <input id={f.name} name={f.name} type="checkbox" defaultChecked={f.value === true} className="size-4" />
                    <Label htmlFor={f.name}>{f.label}</Label>
                  </>
                ) : (
                  <>
                    <Label htmlFor={f.name}>{f.label}{f.required && " *"}</Label>
                    {f.type === "select" ? (
                      <select id={f.name} name={f.name} defaultValue={String(f.value ?? "")} required={f.required} className={SELECT}>
                        <option value="">Select…</option>
                        {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : f.type === "textarea" ? (
                      <textarea id={f.name} name={f.name} defaultValue={String(f.value ?? "")} required={f.required} placeholder={f.placeholder} rows={3} className="w-full rounded-lg border bg-background p-2 text-sm" />
                    ) : (
                      <Input id={f.name} name={f.name} type={f.type ?? "text"} step={f.type === "number" ? "any" : undefined} defaultValue={String(f.value ?? "")} required={f.required} placeholder={f.placeholder} />
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
          {error && <p className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={pending} className="bg-blue-600 text-white hover:bg-blue-700">{pending ? "Saving…" : submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** One-click server action, optionally asking for a reason first. */
export function ActionButton({ label, action, ask, variant = "outline", size = "xs" }: {
  label: string; action: (reason: string) => Promise<Result>; ask?: string
  variant?: "default" | "outline" | "secondary" | "destructive"; size?: "default" | "sm" | "xs"
}) {
  const [pending, start] = useTransition()
  const router = useRouter()
  return (
    <Button type="button" size={size} variant={variant} disabled={pending} onClick={() => {
      const reason = ask ? window.prompt(ask) : ""
      if (reason === null) return
      start(async () => {
        const r = await action(reason ?? "")
        if (r.error) return void toast.error(r.error)
        toast.success("Done")
        router.refresh()
      })
    }}>{label}</Button>
  )
}
