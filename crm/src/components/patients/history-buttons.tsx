"use client"

import { useState } from "react"
import { Download, Eye, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** The patient's whole record (details, visits, every report and bill) as one PDF: view, print or download. */
export function PatientHistoryButtons({ patientId, className }: { patientId: string; className?: string }) {
  const [busy, setBusy] = useState(false)
  const url = `/api/patient-history/${patientId}`

  const print = () => {
    setBusy(true)
    document.getElementById("history-frame")?.remove()
    const frame = document.createElement("iframe")
    frame.id = "history-frame"
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden"
    frame.onload = () => {
      setBusy(false)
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

  return (
    <div className={cn("flex flex-wrap items-center gap-2 print:hidden", className)}>
      <Button size="sm" className="gap-1.5" onClick={print} disabled={busy}>
        <Printer className="h-4 w-4" /> {busy ? "Preparing…" : "Print full history"}
      </Button>
      <Button size="sm" variant="outline" className="gap-1.5" nativeButton={false} render={<a href={`${url}?download=1`} download><Download className="h-4 w-4" /> Download full history</a>} />
      <Button size="sm" variant="outline" className="gap-1.5" nativeButton={false} render={<a href={url} target="_blank" rel="noopener noreferrer"><Eye className="h-4 w-4" /> View</a>} />
    </div>
  )
}
