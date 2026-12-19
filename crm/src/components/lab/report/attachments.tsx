"use client"

import { useCallback, useEffect, useState } from "react"
import { Paperclip, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ATTACHMENT_ACCEPT, ATTACHMENT_MAX_BYTES } from "@/lib/attachments"

type Stored = { id: string; fileName: string }

export function PatientAttachments({ patientId, compact }: { patientId: string; compact?: boolean }) {
  const [files, setFiles] = useState<Stored[]>([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const url = `/api/attachments?section=patient-documents&id=${patientId}`
  const load = useCallback(
    () => fetch(url).then((r) => (r.ok ? r.json() : [])).then(setFiles).catch(() => {}),
    [url],
  )
  useEffect(() => { void load() }, [load])

  const upload = async (file: File | undefined) => {
    if (!file) return
    if (file.size > ATTACHMENT_MAX_BYTES) return void toast.error("File is larger than 4 MB")
    const body = new FormData()
    body.set("section", "patient-documents")
    body.set("id", patientId)
    body.set("file", file)
    setBusy(true)
    const res = await fetch("/api/attachments", { method: "POST", body }).catch(() => null)
    setBusy(false)
    if (!res?.ok) return void toast.error((await res?.json().catch(() => null))?.error ?? "Could not upload")
    toast.success("Attachment added")
    void load()
  }
  const remove = async (id: string) => {
    if (!window.confirm("Delete this attachment?")) return
    const res = await fetch(`/api/attachments/${id}`, { method: "DELETE" }).catch(() => null)
    if (!res?.ok) return void toast.error((await res?.json().catch(() => null))?.error ?? "Could not delete")
    void load()
  }

  return (
    <>
      <Button type="button" size="sm" variant="outline" className="gap-1" onClick={() => setOpen(true)} aria-label="Patient attachments">
        <Paperclip className="h-3.5 w-3.5" />
        {files.length}
        {compact ? " Patient Attachments" : <Plus className="h-3.5 w-3.5" />}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Patient Attachments</DialogTitle></DialogHeader>
          <div className="space-y-2 text-sm">
            {files.length === 0 && <p className="text-muted-foreground">No attachments yet.</p>}
            {files.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-2 border-b pb-1">
                <a className="truncate hover:underline" href={`/api/attachments/${f.id}`} target="_blank" rel="noopener noreferrer">{f.fileName}</a>
                <Button type="button" size="sm" variant="ghost" aria-label={`Delete ${f.fileName}`} onClick={() => remove(f.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            ))}
            <Input type="file" accept={ATTACHMENT_ACCEPT} disabled={busy} aria-label="Upload attachment" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = "" }} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
