"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { toast } from "sonner"
import { Download, Eye, Paperclip, Printer, Trash2 } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { canUseSection, sectionForPath, SECTIONS, type SectionKey } from "@/lib/sections"
import { ATTACHMENT_ACCEPT, ATTACHMENT_MAX_BYTES, viewableInBrowser } from "@/lib/attachments"
import { cn } from "@/lib/utils"

type FileRow = { id: string; fileName: string; mimeType: string; sizeBytes: number }

/** Prints one document through a hidden frame, so the rest of the screen never reaches the printer. */
export function printUrl(url: string) {
  document.getElementById("print-frame")?.remove()
  const frame = document.createElement("iframe")
  frame.id = "print-frame"
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden"
  frame.onload = () => {
    try {
      frame.contentWindow?.focus()
      frame.contentWindow?.print()
    } catch {
      window.open(url, "_blank", "noopener")
    }
  }
  frame.src = url
  document.body.appendChild(frame)
}

/** One calm colour per area of the hospital, so each screen is recognisable. */
const HUES: Record<string, string> = {
  patients: "blue", appointments: "teal", schedule: "teal", queue: "amber", "waiting-list": "amber", "follow-ups": "green",
  communications: "green", lab: "violet", clinical: "violet", inventory: "teal", "rate-card": "teal", directory: "blue",
  billing: "green", finance: "green", services: "teal", reports: "blue", staff: "rose", "audit-logs": "rose", documents: "blue", website: "violet",
}

const btn = cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")

/** View, print and download for one section, plus "Choose file" attachments. */
export function SectionBar({ section, id = "" }: { section: SectionKey; id?: string }) {
  const [files, setFiles] = useState<FileRow[]>([])
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const query = new URLSearchParams({ section, id }).toString()
  const href = `/api/section/${section}${id ? `?id=${encodeURIComponent(id)}` : ""}`

  const load = useCallback(async () => {
    const res = await fetch(`/api/attachments?${query}`)
    if (res.ok) setFiles(await res.json())
  }, [query])

  useEffect(() => {
    let live = true
    fetch(`/api/attachments?${query}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => live && setFiles(rows))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [query])

  async function upload(file: File) {
    if (file.size > ATTACHMENT_MAX_BYTES) {
      toast.error("File is larger than 4 MB")
      return
    }
    setBusy(true)
    const body = new FormData()
    body.set("section", section)
    body.set("id", id)
    body.set("file", file)
    try {
      const res = await fetch("/api/attachments", { method: "POST", body })
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Upload failed")
      toast.success("File added")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed")
    } finally {
      setBusy(false)
    }
  }

  async function remove(file: FileRow) {
    if (!confirm(`Delete ${file.fileName}?`)) return
    const res = await fetch(`/api/attachments/${file.id}`, { method: "DELETE" })
    if (!res.ok) toast.error((await res.json().catch(() => null))?.error ?? "Could not delete")
    await load()
  }

  return (
    <div className="mb-4 print:hidden" data-hue={HUES[SECTIONS[section].scope] ?? "blue"}>
      <div className={`tint tint-${HUES[SECTIONS[section].scope] ?? "blue"} flex flex-wrap items-center gap-2 rounded-xl px-3 py-2`}>
        <span className="mr-auto text-xs font-medium text-muted-foreground">{SECTIONS[section].title}</span>
        <a href={href} target="_blank" rel="noopener noreferrer" className={btn}>
          <Eye className="h-3.5 w-3.5" /> View
        </a>
        <button type="button" className={btn} onClick={() => printUrl(href)}>
          <Printer className="h-3.5 w-3.5" /> Print
        </button>
        <a href={`${href}${id ? "&" : "?"}download=1`} download className={btn}>
          <Download className="h-3.5 w-3.5" /> Download
        </a>
        <button type="button" className={btn} disabled={busy} onClick={() => input.current?.click()}>
          <Paperclip className="h-3.5 w-3.5" /> {busy ? "Uploading…" : "Choose file"}
        </button>
        <input
          ref={input}
          type="file"
          accept={ATTACHMENT_ACCEPT}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) upload(f)
            e.target.value = ""
          }}
        />
      </div>
      {files.length > 0 && (
        <ul className="mt-2 divide-y rounded-lg border bg-card">
          {files.map((f) => {
            const url = `/api/attachments/${f.id}`
            const viewable = viewableInBrowser(f.mimeType)
            return (
              <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                <span className="mr-auto min-w-0 truncate">{f.fileName}</span>
                <span className="text-xs tabular-nums text-muted-foreground">{Math.ceil(f.sizeBytes / 1024)} KB</span>
                {viewable && (
                  <>
                    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`View ${f.fileName}`} title="View">
                      <Eye className="h-4 w-4" />
                    </a>
                    <button type="button" onClick={() => printUrl(url)} aria-label={`Print ${f.fileName}`} title="Print">
                      <Printer className="h-4 w-4" />
                    </button>
                  </>
                )}
                <a href={`${url}?download=1`} download aria-label={`Download ${f.fileName}`} title="Download">
                  <Download className="h-4 w-4" />
                </a>
                <button type="button" onClick={() => remove(f)} aria-label={`Delete ${f.fileName}`} title="Delete" className="text-destructive">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Puts the bar on whichever section the current URL shows. */
export function RouteSectionBar({ role, permissions }: { role: string; permissions?: string[] }) {
  const hit = sectionForPath(usePathname())
  if (!hit || !canUseSection({ role, permissions }, hit.section)) return null
  return <SectionBar key={`${hit.section}-${hit.id ?? ""}`} section={hit.section} id={hit.id} />
}
